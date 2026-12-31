# Project Status & Handoff Report

**Project:** Intelligent Job Scam Detection System Using Machine Learning  
**Date:** 2026-12-31  
**Environment:** Fedora Linux, Python `.venv`, VS Code Jupyter  
**Purpose of this file:** Hand off to another assistant (e.g. Claude) so work continues without reinventing completed stages.

---

## 1. Objective (reminder)

Build an academically sound system that classifies online job ads as legitimate vs potentially fraudulent using NLP + ML + XAI, with:

- Reproducible experiments (notebooks)
- Saved ML pipeline
- FastAPI backend
- Next.js frontend dashboard
- Real metrics only (no invented results)

**Disclaimer required in all user-facing copy:** the system estimates risk; it does **not** prove a job is fraudulent.

---

## 2. Dataset

| Item | Detail |
|------|--------|
| Name | EMSCAD (Employment Scam Aegean Dataset) |
| Local raw file | `data/raw/jobs.csv` (~48 MB) |
| Paper | Vidros et al., Future Internet 2017, 9(1):6 — https://doi.org/10.3390/fi9010006 |
| Kaggle mirror | https://www.kaggle.com/datasets/shivamb/real-or-fake-fake-jobposting-prediction |
| Original host | `emscad.samos.aegean.gr` (generally offline) |
| Raw shape | **17,880 × 18** |
| Raw classes | 17,014 legitimate / **866** fraudulent (**4.84%**) |
| Target | `fraudulent` ∈ {0, 1} |

### Known limitations (must stay in docs/presentation)

- Ads from ~2012–2014 (Workable); may not generalize to 2026 scam language
- Source/platform bias
- Possible rare label noise (noted by authors)
- Strong class imbalance
- Missing fields are common; **missing ≠ fraud** (especially `salary_range`)

---

## 3. What Has Been Done

### Stage 1 — Dataset collection & inspection ✅

- Project scaffold created (folders, `.gitignore`, `requirements-stage1.txt`)
- Dataset placed at `data/raw/jobs.csv`
- `.venv` created; packages installed; Jupyter kernel issues resolved (must use `.venv`)
- Notebook: `notebooks/01_data_exploration.ipynb`

### Stage 2 — EDA ✅ (in `01_data_exploration.ipynb`)

Key empirical findings:

- Top missingness: `salary_range` ~84%, `department` ~65%, `required_education` ~45%
- Exact full-row duplicates: **0**
- Missingness differs by class:
  - `company_profile` missing: fraud **67.8%** vs legit **16.0%**
  - No logo rate: fraud **67.3%** vs legit **18.1%**
  - `salary_range` missing is **higher for legitimate** (84.5%) than fraud (74.3%) → do not treat missing salary as a scam rule
- Median text lengths (after empty fill):
  - `company_profile`: legit 588 vs fraud **0**
  - `description`: 1027 vs 844.5
  - `requirements`: 476.5 vs 249
- Fraud rates by flags (baseline ~4.84%):
  - `has_company_logo=0` → **15.93%** fraud
  - `has_company_logo=1` → **1.99%** fraud
  - `telecommuting=1` → 8.34%
  - `has_questions=0` → 6.78% vs `1` → 2.84%

### Stage 3 — Data cleaning ✅

- Cleaning ran successfully (logic lived in a notebook cell; **no dedicated `02_data_cleaning.ipynb` file was saved** — recreate if needed)
- Text HTML/tag cleanup + whitespace normalization
- Text-key dedupe on `title + company_profile + description + requirements`
- Added flags: `has_salary`, `has_company_profile`
- Output: `data/processed/jobs_clean.csv`

| Metric | Value |
|--------|-------|
| Before | 17,880 |
| Exact dupes | 0 |
| Duplicate text-keys removed | 1,887 |
| After | **15,993** (15,278 legit / **715** fraud ≈ **4.47%**) |

### Stage 4 — NLP / TF-IDF ✅

- Notebook: `notebooks/03_nlp_preprocessing.ipynb`
- Combined text: title + company_profile + description + requirements + benefits
- `TfidfVectorizer`: lowercase, english stop words, ngrams (1,2), `min_df=2`, `max_df=0.95`, `max_features=5000`
- Shape learned on full cleaned data (exploratory): `(15993, 5000)`
- **Issue noted:** vocabulary still contains HTML/Word artifacts (`0in`, `0pt`, `mso`, numeric tokens). Partial regex cleanup added in later feature notebook; can be improved further.

### Stage 5 — Feature engineering + leakage-safe split ✅

- Notebook: `notebooks/04_feature_engineering.ipynb`
- Features:
  - TF-IDF (5000)
  - Meta/flags: `telecommuting`, `has_company_logo`, `has_questions`, `has_salary`, `has_company_profile`, `desc_len`, `profile_len`, `req_len`, `suspicious_term_count`
  - One-hot: `employment_type`, `required_experience` (14 columns)
- **Critical rule implemented:** stratified train/test split **before** fitting TF-IDF / OneHotEncoder (`random_state=42`, `test_size=0.2`)
- Resulting matrices: **train (12794, 5023)**, **test (3199, 5023)**
- Fraud rate train/test: **0.0447 / 0.0447**

### Stage 6 — Baseline model (Logistic Regression) ✅

- Notebook: `notebooks/05_model_training.ipynb` (self-contained: rebuilds features then trains)
- Model: `LogisticRegression(max_iter=1000, class_weight="balanced", solver="liblinear", random_state=42)`
- Artifacts:
  - `models/scam_detector_lr.joblib` — dict with `model`, `vectorizer`, `encoder`, `num_flag_cols`, `cat_cols`, `metrics`, `model_name`, `model_version`
  - `models/metrics_lr.json`

#### Actual test metrics (do not invent replacements)

```json
{
  "accuracy": 0.9506,
  "precision_fraud": 0.4731,
  "recall_fraud": 0.9231,
  "f1_fraud": 0.6256,
  "roc_auc": 0.9836,
  "pr_auc": 0.8041,
  "confusion_matrix": [[2909, 147], [11, 132]]
}
```

Interpretation held in teaching:

- High **recall** (catch scams): 132/143 TP, only **11 FN**
- Moderate **precision**: many **FP** (147) → false alarms
- `class_weight="balanced"` intentionally favors recall over precision
- Prefer **F1 / PR-AUC / fraud recall** over accuracy for model choice

---

### Stage 7 — Model comparison and evaluation ✅

- `python -m src.train` compares 5 models with 5-fold cross-validation on the training split, picks the best by PR-AUC, sets two thresholds from out-of-fold scores, then scores the test split
- Winner: Logistic Regression with a light penalty (`alpha=0.1`), version 1.0.0
- Results: `models/metrics.json`, notebook `06_model_evaluation.ipynb`, table in `README.md`

### Stage 8 — SHAP ✅

- `src/explain.py`; notebook `07_shap_explainability.ipynb` confirms the values equal the SHAP library's

### Stage 9 — Backend ✅

- FastAPI in `backend/`: `GET /health`, `GET /model-info`, `POST /predict`; model loaded once at startup

### Stage 10 — Frontend ✅

- Next.js in `frontend/`: home page with a quick check, detailed check, result, how it decides, accuracy; every metric comes from `/model-info`

### Stage 11 — Tests and docs ✅

- `python -m pytest`; `docs/ARCHITECTURE.md`; `docs/PRESENTATION.md` (slide outline)

### Stage 12 — Redesign and stronger backend ✅

- Design idea: a fake job ad is bait. A sky, a sea of satin ribbons and one object per verdict: life ring (low), float (medium), hook (high)
- The verdict and the score scale are ribbons (`components/risk.tsx`); colours and type are in `app/globals.css`
- The 3D pictures in `frontend/art/` are rendered for this project from `frontend/art/source/scene.js` (see its README)
- `src/red_flags.py`: eight phrase checks with quotes; a critical one lifts low to medium
- `backend/guards.py`: size limit, per-visitor and total rate limits, request ids, one error format; `/ready` and `/predict/batch` added
- Fixed slow text patterns that let one ad occupy the server for seconds

---

## 4. Current Repository State

- Both CSV files are committed. `models/` is gitignored: run `python -m src.train` after cloning (one to two minutes).
- Setup and run commands: `README.md`, "Quick start". Design and API: `docs/ARCHITECTURE.md`.
- Notebook 05 and `scam_detector_lr.joblib` are the v0.1 baseline. The API serves `scam_detector.joblib` (v1.0.0).
- VS Code: select `.venv/bin/python` as interpreter and Jupyter kernel.
- Notebook 05 uses the `liblinear` solver, which scikit-learn 1.12 removes; `requirements.txt` pins below that.

---

## 5. Known Limits and Possible Next Steps

1. Some ads repeat a description under a new title and appear in both train and test. `metrics_unseen_descriptions` reports results without them. A group-aware split would remove the issue at the source.
2. The score is not a calibrated probability. Calibration would need its own held-out fold.
3. The data is from 2012–2014 and one platform. Newer labelled ads would help most.
4. Ads without a logo or company profile score higher, so small honest employers may be flagged.
5. Turn `docs/PRESENTATION.md` into slides.
6. No deployment setup yet (hosting, HTTPS, a reverse proxy that sets `X-Forwarded-For`).
7. The phrase checks need newer labelled ads to measure how many scams they catch.

---

## 6. Important Technical Decisions Already Made

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Deduping | Text-key dedupe, keep first | Exact `duplicated()` found 0; paper notes reused ads |
| Missing salary | Availability flag only | Missing more common in legitimate ads |
| Vectorizer fit | Train only | Prevent leakage |
| Split | Stratified 80/20, `random_state=42` | Reproducible, preserves imbalance |
| Baseline model | Logistic Regression + `class_weight="balanced"` | Strong TF-IDF baseline; favors scam recall |
| Feature dim | 5023 | 5000 TF-IDF + 9 meta + 14 one-hot |
| Artifact format | Single joblib dict | Easy API load |
| Model choice (v1.0.0) | Highest cross-validated PR-AUC | Test split never influences a choice |
| Thresholds | Medium: best F2, High: best F1, out-of-fold | A missed scam costs more than a false alarm |
| Suspicious terms | Whole-word match | "fee" used to match "coffee" and "feedback" |
| Links, emails, phones | Real ones map to EMSCAD's masked tokens | Pasted ads then look like training ads |

---

## 7. How to Use the Model from Python

```python
from src.predict import Detector

detector = Detector()  # loads models/scam_detector.joblib
print(detector.predict({"title": "Data entry clerk", "description": "Work from home. Pay a small fee to start."}))
```

---

## 8. Student context

- Software engineering student, intermediate Python
- Prefers step-by-step teaching; understands ML engineering, not copy-paste only
- Working in VS Code with project `.venv`
- Do not fabricate metrics; always run experiments
- Do not claim the system proves fraud

---

## 9. Bottom line

All planned stages are done: data, cleaning, features, model comparison, SHAP, `src/` modules, API, dashboard, tests and docs. Section 5 lists what could come next.
