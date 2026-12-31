"""Settings, read once from environment variables."""
from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    allowed_origins: tuple[str, ...] = ("http://localhost:3000", "http://127.0.0.1:3000")
    requests_per_minute: int = 60  # per client; one ad counts as one request
    total_per_minute: int = 1200  # all clients together, because client addresses can be faked
    max_body_bytes: int = 1_000_000

    @classmethod
    def from_env(cls) -> "Settings":
        origins = os.getenv("ALLOWED_ORIGINS")
        return cls(
            allowed_origins=tuple(o.strip() for o in origins.split(",") if o.strip()) if origins else cls.allowed_origins,
            requests_per_minute=int(os.getenv("REQUESTS_PER_MINUTE", cls.requests_per_minute)),
            total_per_minute=int(os.getenv("TOTAL_PER_MINUTE", cls.total_per_minute)),
            max_body_bytes=int(os.getenv("MAX_BODY_BYTES", cls.max_body_bytes)),
        )
