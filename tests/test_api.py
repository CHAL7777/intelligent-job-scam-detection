"""API tests against the real trained artifact (skipped until it exists)."""
import json

import numpy as np
import pytest
from fastapi.testclient import TestClient

import backend.main as api
from backend.guards import RateLimiter
from src.explain import contributions
from src.features import prepare_frame
from src.predict import ARTIFACT, Detector
from src.preprocessing import MODELS_DIR, load_clean
from src.train import split

needs_model = pytest.mark.skipif(not ARTIFACT.exists(), reason="run `python -m src.train` first")
JOB = {"title": "Data entry clerk", "description": "Work from home, no experience needed. Pay a small registration fee to start."}


@pytest.fixture(scope="module")
def client():
    with TestClient(api.app, raise_server_exceptions=False) as c:
        yield c


@pytest.fixture(autouse=True)
def fresh_limiter(client):
    api.app.state.limiter = RateLimiter(10_000)
    api.app.state.total_limiter = RateLimiter(10_000)


@pytest.fixture
def swap_detector(client):
    original = api.app.state.detector
    yield lambda new: setattr(api.app.state, "detector", new)
    api.app.state.detector = original


@needs_model
def test_health_and_ready(client):
    assert client.get("/health").json() == {"status": "ok", "model_loaded": True}
    assert client.get("/ready").json()["status"] == "ready"


@needs_model
def test_model_info_reports_saved_metrics(client):
    info = client.get("/model-info").json()
    saved = json.loads((MODELS_DIR / "metrics.json").read_text())
    for key in ["metrics", "metrics_with_checks", "comparison", "traits", "check_rates"]:
        assert info[key] == saved[key]


@needs_model
def test_predict(client):
    res = client.post("/predict", json=JOB)
    assert res.status_code == 200
    body = res.json()
    p, t = body["probabilities"], body["thresholds"]
    assert p["fraudulent"] + p["legitimate"] == pytest.approx(1, abs=1e-3)
    assert (body["risk_level"] == "high") == (p["fraudulent"] >= t["high"])
    assert [f["id"] for f in body["red_flags"]] == ["upfront_payment"]
    labels = [f["label"] for f in body["factors"]]
    assert "No company profile" in labels and "Short description" in labels and len(labels) == len(set(labels))
    assert "Phrases like “work from home”, “no experience”" in labels
    assert "does not prove" in body["disclaimer"]


@needs_model
def test_critical_flag_lifts_a_low_result(client):
    honest = {
        "title": "Backend Engineer", "has_company_logo": True, "has_questions": True, "employment_type": "Full-time",
        "required_experience": "Mid-Senior level", "requirements": "3+ years with Python and SQL.",
        "company_profile": "We are a 60 person software company building logistics tools for retailers since 2011.",
        "description": "You will design and run our Python services, review code and improve our deployment pipeline.",
    }
    before = client.post("/predict", json=honest).json()
    assert (before["risk_level"], before["raised_by_checks"], before["red_flags"]) == ("low", False, [])
    after = client.post("/predict", json={**honest, "benefits": "Pay the training fee to begin."}).json()
    assert (after["risk_level"], after["raised_by_checks"]) == ("medium", True)
    assert after["prediction"] == "potentially_fraudulent"


@needs_model
def test_limited_text_is_reported(client):
    odd = client.post("/predict", json={"title": "Qwx", "description": "zzkq wqpx vvbn mmkl qqwz xxcv bbnm lkjh"})
    assert odd.json()["limited_text"] is True


@needs_model
def test_batch_matches_single(client):
    other = {**JOB, "title": "Nurse"}
    batch = client.post("/predict/batch", json={"jobs": [JOB, other]}).json()["results"]
    assert batch == [client.post("/predict", json=j).json() for j in (JOB, other)]
    assert client.post("/predict/batch", json={"jobs": []}).status_code == 422
    assert client.post("/predict/batch", json={"jobs": [JOB] * 26}).status_code == 422


@pytest.mark.parametrize("bad, field", [
    ({}, "title"), ({**JOB, "description": "short"}, "description"), ({**JOB, "title": "   "}, "title"),
    ({**JOB, "employment_type": "Nope"}, "employment_type"), ({**JOB, "unknown": 1}, "unknown"),
    ({**JOB, "description": "<p></p>" * 20}, "description"), ({**JOB, "description": "x" * 20_001}, "description"),
])
def test_bad_input_names_the_field_without_echoing_it(client, bad, field):
    res = client.post("/predict", json=bad)
    error = res.json()["error"]
    assert res.status_code == 422 and error["code"] == "invalid_input"
    assert field in [f["field"] for f in error["fields"]]
    assert error["request_id"] == res.headers["x-request-id"]
    assert "input" not in error["fields"][0]


@pytest.mark.parametrize("raw", [b"", b"{", b"[]", b"null", b'{"title": "ab", "description": "\\ud800' + b"a b " * 20 + b'"}', b"\xff\xfe"])
def test_malformed_bodies_never_crash(client, raw):
    res = client.post("/predict", content=raw, headers={"Content-Type": "application/json"})
    assert res.status_code in (200, 400, 422), res.text


def test_large_body_is_refused(client):
    res = client.post("/predict", content=b"x" * 1_000_001)
    assert res.status_code == 413 and res.json()["error"]["code"] == "too_large"
    chunks = (b"x" * 100_000 for _ in range(12))  # no Content-Length
    assert client.post("/predict", content=chunks).status_code == 413


@needs_model
def test_rate_limit(client):
    api.app.state.limiter = RateLimiter(3)
    codes = [client.post("/predict", json=JOB).status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]
    blocked = client.post("/predict", json=JOB)
    assert int(blocked.headers["retry-after"]) > 0 and blocked.json()["error"]["code"] == "too_many_requests"
    assert client.get("/health").status_code == 200
    api.app.state.limiter = RateLimiter(3)
    assert client.post("/predict/batch", json={"jobs": [JOB] * 4}).status_code == 429


@needs_model
def test_total_limit_holds_when_clients_differ(client, monkeypatch):
    api.app.state.limiter = RateLimiter(1)
    api.app.state.total_limiter = RateLimiter(2)
    addresses = iter("abc")
    take = api.app.state.limiter.take
    monkeypatch.setattr(api.app.state.limiter, "take", lambda _client, cost: take(next(addresses), cost))
    assert [client.post("/predict", json=JOB).status_code for _ in range(3)] == [200, 200, 429]


def test_limiter_refills_and_forgets_old_clients():
    now = [0.0]
    limiter = RateLimiter(60, max_clients=2, clock=lambda: now[0])
    assert limiter.take("a", 60) == 0 and limiter.take("a") == pytest.approx(1)
    now[0] = 1
    assert limiter.take("a") == 0
    limiter.take("b"), limiter.take("c")
    assert set(limiter._buckets) == {"b", "c"}


def test_unexpected_error_is_hidden_from_the_client(client, swap_detector):
    class Broken:
        def predict(self, job):
            raise RuntimeError("secret path /srv/model")
    swap_detector(Broken())
    res = client.post("/predict", json=JOB)
    assert res.status_code == 500 and res.json()["error"]["code"] == "internal_error"
    assert "secret" not in res.text and res.headers["x-request-id"]


def test_missing_model_gives_503(client, swap_detector):
    swap_detector(None)
    assert client.get("/health").json()["status"] == "degraded"
    assert client.get("/ready").status_code == 503
    assert client.post("/predict", json=JOB).json()["error"]["code"] == "model_unavailable"


def test_headers_and_unknown_routes(client):
    res = client.get("/nope", headers={"X-Request-ID": "my-request-1"})
    assert res.status_code == 404 and res.json()["error"]["request_id"] == "my-request-1"
    assert res.headers["x-content-type-options"] == "nosniff" and res.headers["cache-control"] == "no-store"
    assert client.get("/health", headers={"X-Request-ID": "bad id\t"}).headers["x-request-id"] != "bad id\t"


@needs_model
def test_served_model_matches_offline_scores():
    """The deployed path gives the same score as training did on held-out ads."""
    detector, df = Detector(), load_clean()
    saved = np.load(MODELS_DIR / "test_predictions.npz")
    _, test_idx = split(df)
    assert (saved["index"] == test_idx).all()
    jobs = df.iloc[test_idx].to_dict("records")
    expected = saved[f"proba_{detector.report['model_name']}"]
    got = detector.model.predict_proba(detector.builder.transform(prepare_frame(df.iloc[test_idx])))[:, 1]
    assert got == pytest.approx(expected, abs=1e-6)
    served = [r["probabilities"]["fraudulent"] for r in detector.predict_many(jobs[:100])]
    assert served == pytest.approx(expected[:100].tolist(), abs=1e-3)


@needs_model
def test_contributions_sum_to_model_output():
    detector = Detector()
    if not hasattr(detector.model, "coef_"):
        pytest.skip("closed form applies to linear models only")
    X = detector.builder.transform(prepare_frame(load_clean().head(20)))
    base = detector.model.decision_function(detector.background.reshape(1, -1))
    total = contributions(detector.model, X, detector.background).sum(axis=1) + base
    assert total == pytest.approx(detector.model.decision_function(X), abs=1e-3)
