"""Protection around the endpoints: request ids, body limit, rate limit, error format.

Job ads can contain personal data, so request bodies are never logged.
"""
from __future__ import annotations

import logging
import re
import threading
import time
import uuid

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse

log = logging.getLogger("uvicorn.error")
_REQUEST_ID = re.compile(r"[\w-]{8,64}")


def error_response(status: int, code: str, message: str, request_id: str = "", headers: dict | None = None,
                   fields: list[dict] | None = None) -> JSONResponse:
    """The one error shape every endpoint uses."""
    body = {"code": code, "message": message, "fields": fields or [], "request_id": request_id}
    return JSONResponse({"error": body}, status_code=status, headers=headers)


class RequestGuard:
    """ASGI middleware: request id, size limit, security headers, access log, last-resort 500."""

    def __init__(self, app, max_body_bytes: int):
        self.app, self.max_body = app, max_body_bytes

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        given = Headers(scope=scope).get("x-request-id", "")
        request_id = given if _REQUEST_ID.fullmatch(given) else uuid.uuid4().hex
        scope.setdefault("state", {})["request_id"] = request_id
        started, status = time.perf_counter(), 0

        async def send_with_headers(message):
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                headers = MutableHeaders(scope=message)
                headers["X-Request-ID"] = request_id
                headers["X-Content-Type-Options"] = "nosniff"
                headers["X-Frame-Options"] = "DENY"
                headers["Referrer-Policy"] = "no-referrer"
                headers.setdefault("Cache-Control", "no-store")
            await send(message)

        try:
            body = await self._read_body(scope, receive)
            if body is None:
                too_large = error_response(413, "too_large", f"The request is larger than {self.max_body:,} bytes.", request_id)
                await too_large(scope, receive, send_with_headers)
            else:
                await self.app(scope, _replay(body, receive), send_with_headers)
        except Exception:
            log.exception("request %s failed", request_id)
            if status:  # the response already started, so it cannot be replaced
                raise
            await error_response(500, "internal_error", "Something went wrong on our side. Try again.", request_id)(
                scope, receive, send_with_headers)
        finally:
            log.info("%s %s %s %.0fms id=%s", scope["method"], scope["path"], status,
                     (time.perf_counter() - started) * 1000, request_id)

    async def _read_body(self, scope, receive) -> bytes | None:
        """Read at most max_body bytes; None when the client sends more."""
        length = Headers(scope=scope).get("content-length", "")
        if length.isdigit() and int(length) > self.max_body:
            return None
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return bytes(body)
            body += message.get("body", b"")
            if len(body) > self.max_body:
                return None
            if not message.get("more_body"):
                return bytes(body)


def _replay(body: bytes, receive):
    sent = False

    async def replay():
        nonlocal sent
        if sent:
            return await receive()
        sent = True
        return {"type": "http.request", "body": body, "more_body": False}
    return replay


class RateLimiter:
    """Token bucket per client, in memory. Run one process, or move this to Redis."""

    def __init__(self, per_minute: int, max_clients: int = 10_000, clock=time.monotonic):
        self.capacity, self.rate = per_minute, per_minute / 60
        self.max_clients, self.clock = max_clients, clock
        self._buckets: dict[str, tuple[float, float]] = {}
        self._lock = threading.Lock()

    def take(self, client: str, cost: int = 1) -> float:
        """Use up tokens; returns 0 when allowed, otherwise the seconds to wait."""
        with self._lock:
            now = self.clock()
            tokens, seen = self._buckets.pop(client, (float(self.capacity), now))
            tokens = min(self.capacity, tokens + (now - seen) * self.rate)
            allowed = tokens >= cost
            # Re-inserting keeps the dict ordered by last use, so the oldest is dropped first.
            self._buckets[client] = (tokens - cost if allowed else tokens, now)
            if len(self._buckets) > self.max_clients:
                self._buckets.pop(next(iter(self._buckets)))
            return 0.0 if allowed else (cost - tokens) / self.rate
