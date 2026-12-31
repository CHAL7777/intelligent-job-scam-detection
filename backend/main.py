"""FastAPI service. Run from the repository root:

    uvicorn backend.main:app --port 8000
"""
from __future__ import annotations

import logging
import math
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException

from backend.config import Settings
from backend.guards import RateLimiter, RequestGuard, error_response
from backend.schemas import JobBatch, JobPosting, Prediction, PredictionBatch
from src.predict import Detector, describe

log = logging.getLogger("uvicorn.error")
settings = Settings.from_env()
DISCLAIMER = ("This is a statistical risk estimate from a model trained on 2012-2014 job ads. "
              "It does not prove that a posting is, or is not, a scam.")
CODES = {404: "not_found", 405: "method_not_allowed", 429: "too_many_requests", 503: "model_unavailable"}
SELF_TEST = {"title": "Office assistant", "description": "Answer the phone, plan meetings and greet our visitors."}


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Load once and score one ad, so a broken model shows up now and not on a user's request.
    # On failure the service stays up and reports itself as not ready.
    logging.getLogger("uvicorn.access").disabled = True  # RequestGuard logs each request, with its id
    app.state.limiter = RateLimiter(settings.requests_per_minute)
    app.state.total_limiter = RateLimiter(settings.total_per_minute)
    app.state.detector = None
    try:
        detector = Detector()
        detector.predict(SELF_TEST)
        app.state.detector = detector
    except Exception as error:
        log.error("model not loaded: %s", error)
    yield


app = FastAPI(title="Job Scam Detection API", version="1.1.0", lifespan=lifespan,
              description="Estimates how closely a job ad resembles known employment scams.")
app.add_middleware(CORSMiddleware, allow_origins=list(settings.allowed_origins),
                   allow_methods=["GET", "POST"], allow_headers=["Content-Type"], expose_headers=["X-Request-ID"])
app.add_middleware(RequestGuard, max_body_bytes=settings.max_body_bytes)


@app.exception_handler(StarletteHTTPException)
async def http_error(request: Request, error: StarletteHTTPException):
    return error_response(error.status_code, CODES.get(error.status_code, "error"), str(error.detail),
                          request.state.request_id, error.headers)


@app.exception_handler(RequestValidationError)
async def invalid_input(request: Request, error: RequestValidationError):
    # Pydantic's default response repeats the submitted text; this one names the fields only.
    fields = [{"field": ".".join(str(p) for p in e["loc"] if p != "body") or "body",
               "message": e["msg"].removeprefix("Value error, ")} for e in error.errors()]
    return error_response(422, "invalid_input", "Some fields need attention.", request.state.request_id, fields=fields)


def get_detector(request: Request) -> Detector:
    detector = request.app.state.detector
    if detector is None:
        raise HTTPException(503, "The model is not available. Run `python -m src.train`, then restart the API.")
    return detector


def spend(request: Request, cost: int = 1) -> None:
    client = request.client.host if request.client else "unknown"
    state = request.app.state
    wait = math.ceil(state.limiter.take(client, cost) or state.total_limiter.take("all", cost))
    if wait:
        raise HTTPException(429, f"Too many requests. Try again in {wait} second{'' if wait == 1 else 's'}.", {"Retry-After": str(wait)})


def rate_limited(request: Request) -> None:
    spend(request)


@app.get("/health", summary="Is the process running?")
def health(request: Request) -> dict:
    loaded = request.app.state.detector is not None
    return {"status": "ok" if loaded else "degraded", "model_loaded": loaded}


@app.get("/ready", summary="Can it score ads? 503 until the model is loaded")
def ready(detector: Detector = Depends(get_detector)) -> dict:
    return {"status": "ready", "model_version": detector.report["model_version"]}


@app.get("/model-info", summary="Metrics, thresholds, comparison and feature importance")
def model_info(detector: Detector = Depends(get_detector)) -> dict:
    report = detector.report
    importance = [{**f, "label": describe(f["feature"])} for f in report["global_importance"]]
    return {**report, "global_importance": importance, "disclaimer": DISCLAIMER}


@app.post("/predict", response_model=Prediction, dependencies=[Depends(rate_limited)], summary="Score one ad")
def predict(job: JobPosting, detector: Detector = Depends(get_detector)) -> dict:
    return {**detector.predict(job.model_dump()), "disclaimer": DISCLAIMER}


@app.post("/predict/batch", response_model=PredictionBatch, dependencies=[Depends(rate_limited)],
          summary="Score up to 25 ads; each counts towards the rate limit")
def predict_batch(batch: JobBatch, request: Request, detector: Detector = Depends(get_detector)) -> dict:
    if len(batch.jobs) > 1:
        spend(request, len(batch.jobs) - 1)
    results = detector.predict_many([job.model_dump() for job in batch.jobs])
    return {"results": [{**r, "disclaimer": DISCLAIMER} for r in results]}
