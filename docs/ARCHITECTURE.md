# Architecture

```mermaid
flowchart LR
  subgraph Training["Training (offline): python -m src.train"]
    RAW[data/raw/jobs.csv] --> CLEAN[preprocessing.py<br/>clean + remove repeats]
    CLEAN --> SPLIT[80/20 stratified split]
    SPLIT --> CV[5-fold CV on the training part<br/>choose model + thresholds]
    CV --> FIT[Refit on the training part]
    FIT --> ART[(models/scam_detector.joblib<br/>models/metrics.json)]
    SPLIT -->|test part, scored once| ART
  end
  subgraph Serving
    UI[Next.js frontend :3000] -->|proxy.ts forwards /api/*| GUARD[guards.py<br/>size limit, rate limit, request id]
    GUARD --> API[FastAPI backend :8000]
    API --> DET[predict.py + explain.py + red_flags.py]
    ART -->|loaded once at startup| DET
  end
```

| Part | Responsibility |
|------|----------------|
| `src/preprocessing.py` | Text cleaning and removal of repeated ads |
| `src/features.py` | TF-IDF, numeric flags and one-hot features; fitted on training rows only |
| `src/train.py` | Model comparison, threshold choice, test metrics, saved artifact |
| `src/evaluate.py` | Fraud-class metrics, thresholds and curves |
| `src/explain.py` | SHAP values, global and per ad |
| `src/red_flags.py` | Eight fixed phrase checks that quote the words they found |
| `src/predict.py` | `Detector`: scores one ad and explains the score |
| `backend/main.py`, `schemas.py` | Endpoints and input validation |
| `backend/guards.py` | Body size limit, rate limits, request ids, security headers, error format |
| `backend/config.py` | Settings from environment variables |
| `frontend/` | Pages; every metric shown comes from `/model-info` |

Training and serving both call `prepare_frame()` and the same fitted `FeatureBuilder`. A test
(`test_served_model_matches_offline_scores`) checks that the API path gives the scores training recorded.

## API

| Method | Path | Returns |
|--------|------|---------|
| GET | `/health` | `ok`, or `degraded` when no model file exists |
| GET | `/ready` | 200 once the model is loaded and has scored a test ad, otherwise 503 |
| GET | `/model-info` | Version, dataset, thresholds, metrics, model comparison, curves, global importance |
| POST | `/predict` | Risk level, probabilities, contributing factors, red flags with quotes, disclaimer |
| POST | `/predict/batch` | The same for 1 to 25 ads: `{"jobs": [...]}` |

`POST /predict` needs `title` and `description` (30+ characters). Every error has the same shape:

```json
{"error": {"code": "invalid_input", "message": "Some fields need attention.",
           "fields": [{"field": "description", "message": "..."}], "request_id": "..."}}
```

| Status | Code | When |
|--------|------|------|
| 413 | `too_large` | Body over 1 MB |
| 422 | `invalid_input` | A field is missing or not valid; the submitted text is not echoed back |
| 429 | `too_many_requests` | Over the limit; `Retry-After` says how long to wait |
| 500 | `internal_error` | Unexpected failure; details go to the log only |
| 503 | `model_unavailable` | No usable model file |

Interactive docs: <http://localhost:8000/docs>.

```bash
curl -s localhost:8000/predict -H 'Content-Type: application/json' -d '{
  "title": "Data entry clerk",
  "description": "Work from home, no experience needed. Pay a small registration fee to start."
}'
```

## Risk levels

- **Medium** starts at the threshold with the best F2 score. F2 weights recall over precision, because a missed scam costs more than a false alarm.
- **High** starts at the threshold with the best F1 score.

Both come from out-of-fold scores on the training part, never from the test part.
The score ranks ads; it is not a calibrated chance that an ad is a scam.

## Phrase checks

The model learned from 2012–2014 ads, so `src/red_flags.py` also looks for things a person can verify: upfront fees,
requests for bank or identity details, moving money, chat-app contact, free email addresses, very high pay, easy-money
promises and shortened links. The first three lift a low result to medium; the others are shown as warnings.

What the data says: together they flag about 0.2% of honest ads, and on the test split they change no result.
EMSCAD scams rarely contain these phrases, so **how many modern scams they catch is not measured**. A check for
"apply now" style pressure was dropped because honest ads used it as often as scams.

## Protection

- Job ads can contain personal data: request bodies are never logged or stored. The browser keeps the last ad and result in its own tab.
- Limits: 60 ads a minute per visitor and 1,200 in total. Counters are in memory, so run one process, or move them to Redis.
- Behind a reverse proxy, make it overwrite `X-Forwarded-For`; otherwise visitors can fake their address. The total limit holds either way.
- All text patterns have bounded repeats. Before that, an ad of 20,000 digits took 6.5 seconds; tests keep hostile input under 0.5.

## Configuration

| Variable | Used by | Default |
|----------|---------|---------|
| `BACKEND_URL` | frontend, read when it starts | `http://127.0.0.1:8000` |
| `REQUESTS_PER_MINUTE` | backend, per visitor | `60` |
| `TOTAL_PER_MINUTE` | backend, all visitors together | `1200` |
| `MAX_BODY_BYTES` | backend | `1000000` |
| `ALLOWED_ORIGINS` | backend, comma-separated | `http://localhost:3000,http://127.0.0.1:3000` |

The joblib file runs code when loaded, so only load artifacts you trained yourself.
