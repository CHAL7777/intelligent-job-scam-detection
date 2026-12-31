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

## 4. Current Repository State

```text
intelligent-job-scam-detection/
├── data/
│   ├── raw/jobs.csv                 ✅ EMSCAD
│   ├── processed/jobs_clean.csv     ✅ cleaned + flags
│   └── README.md
├── notebooks/
│   ├── 01_data_exploration.ipynb    ✅
│   ├── 02_data_cleaning.ipynb       ❌ missing (cleaning done but not saved as this file)
│   ├── 03_nlp_preprocessing.ipynb   ✅
│   ├── 04_feature_engineering.ipynb ✅
│   ├── 05_model_training.ipynb      ✅ LR baseline
│   ├── 06_model_evaluation.ipynb    ❌ not created
│   └── 07_shap_explainability.ipynb ❌ not created
├── models/
│   ├── scam_detector_lr.joblib      ✅
│   └── metrics_lr.json              ✅
├── src/                             ❌ empty (no modules yet)
├── backend/                         ❌ empty scaffold only
├── frontend/                        ❌ empty
├── tests/                           ❌ empty
├── requirements-stage1.txt          ⚠️ only early deps (pandas/matplotlib/seaborn/jupyter)
├── README.md                        ⚠️ stub only
├── PROJECT_STATUS.md                ✅ this file
└── .venv/                           ✅ local env (not committed)
```

### Environment notes for VS Code

- Always select interpreter / Jupyter kernel:  
  `.../intelligent-job-scam-detection/.venv/bin/python`
- Kernel display name registered: `Python job-scam-venv`
- Notebooks do **not** share variables across files — each training notebook must rebuild features or load saved artifacts

---

## 5. What Is Left To Do

### A. ML / science (continue experiments)

1. **Recreate `02_data_cleaning.ipynb`** from the cleaning script already run (documentation completeness).
2. **Improve text cleaning** (strip more HTML/CSS/number junk before TF-IDF).
3. **Model comparison** on the **same** stratified split / methodology:
   - Multinomial Naive Bayes (text-focused; may need text-only or non-negative features)
   - Random Forest
   - Gradient Boosting (e.g. HistGradientBoosting or sklearn GBM)
   - Compare with fraud precision/recall/F1, ROC-AUC, PR-AUC — not accuracy alone
4. **Proper evaluation notebook** (`06_model_evaluation.ipynb`): confusion matrices, model comparison charts, FP/FN discussion.
5. **Class imbalance options** (optional): compare `class_weight` vs resampling **inside train fold only** (no leakage).
6. **SHAP** (`07_shap_explainability.ipynb`):
   - Global importance
   - Local explanations for single predictions
   - Must be consistent with the **actual** trained pipeline
   - For LR + sparse TF-IDF, prefer a tractable approach (e.g. linear explainer / sampled features); document limitations
7. **Export production inference helper** in `src/` (`preprocessing.py`, `features.py`, `predict.py`, `train.py`, `evaluate.py`) so API doesn’t depend on notebooks.
8. **Full `requirements.txt`** (sklearn, scipy, joblib, shap, fastapi, uvicorn, pydantic, etc.).

### B. Backend (not started)

- FastAPI app under `backend/`
- Load `models/scam_detector_lr.joblib` once at startup (never retrain per request)
- Endpoints:
  - `GET /health`
  - `GET /model-info` (version + **real** metrics from JSON)
  - `POST /predict` (Pydantic schemas; return class, probabilities, version, explanation payload)
- Error handling + basic tests

### C. Frontend (not started)

- Next.js + TypeScript + Tailwind
- Dark navy/blue AI security dashboard theme
- Pages: Dashboard, Analyze form, Results, Explainability, Model Performance
- Charts via Recharts; icons via Lucide
- All displayed metrics must come from real experiment files / API — no fake numbers

### D. Integration & delivery

- Frontend ↔ backend wiring
- Tests + testing docs
- Comprehensive GitHub README (dataset citation, setup, limitations, how to reproduce)
- Architecture diagram
- University presentation materials
- Git hygiene: do not commit raw/processed CSVs or large binaries unless intentional; `.gitignore` already ignores `data/raw/*`, `data/processed/*`, `models/*` (keep regenerating instructions)

---

## 6. Recommended Next Session Order (for Claude)

1. Freeze LR as baseline; add model comparison notebook with identical split (`random_state=42`).
2. Pick best model by **fraud F1 / PR-AUC / recall tradeoff**; save new joblib if better.
3. SHAP notebook + save example explanations.
4. Refactor inference into `src/predict.py`.
5. FastAPI backend serving the saved artifact.
6. Next.js frontend consuming `/predict` and `/model-info`.
7. Polish README + presentation.

---

## 7. Important Technical Decisions Already Made

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Deduping | Text-key dedupe, keep first | Exact `duplicated()` found 0; paper notes reused ads |
| Missing salary | Availability flag only | Missing more common in legitimate ads |
| Vectorizer fit | Train only | Prevent leakage |
| Split | Stratified 80/20, `random_state=42` | Reproducible, preserves imbalance |
| Baseline model | Logistic Regression + `class_weight="balanced"` | Strong TF-IDF baseline; favors scam recall |
| Feature dim | 5023 | 5000 TF-IDF + 9 meta + 14 one-hot |
| Artifact format | Single joblib dict | Easy API load |

---

## 8. How to Reload the Trained Baseline

```python
import joblib
artifact = joblib.load("models/scam_detector_lr.joblib")
model = artifact["model"]
vectorizer = artifact["vectorizer"]
encoder = artifact["encoder"]
metrics = artifact["metrics"]
print(artifact["model_version"], metrics)
```

Note: end-to-end prediction for a raw job form still needs the same feature-building steps used at train time (text concat, meta flags, lengths, suspicious term count, one-hot cats). This logic should be centralized in `src/` next.

---

## 9. Student context

- Software engineering student, intermediate Python
- Prefers step-by-step teaching; understands ML engineering, not copy-paste only
- Working in VS Code with project `.venv`
- Do not fabricate metrics; always run experiments
- Do not claim the system proves fraud

---

## 10. Bottom line

**Done:** data → EDA → clean → TF-IDF/features → leakage-safe split → Logistic Regression baseline with real metrics and saved artifacts.  

**Not done:** model comparison, SHAP, `src/` modules, FastAPI, Next.js, tests, full README/presentation.

Continue from **model comparison** or **SHAP**, then backend/frontend.
