# Intelligent Job Scam Detection System

NLP + Machine Learning system that estimates whether an online job advertisement is **legitimate** or **potentially fraudulent**, with SHAP explanations, a FastAPI backend, and a Next.js dashboard.

> **Important:** Predictions are probabilistic risk estimates for research and education. They do **not** prove that a posting is a scam. Always combine model output with human judgment and official reporting channels.

---

## Highlights

| Area | Status |
|------|--------|
| EMSCAD dataset + EDA | Done |
| Cleaning, TF-IDF, feature engineering | Done |
| Leakage-safe stratified train/test split | Done |
| Logistic Regression baseline (`class_weight="balanced"`) | Done |
| Model comparison (5 models, cross-validated) | Done |
| SHAP explanations, global and per ad | Done |
| FastAPI backend, Next.js dashboard, tests | Done |

**Current model (v1.0.0)**: Logistic Regression with a light penalty, on the held-out 20% (`random_state=42`, 3,199 ads, 143 scams):

| Setting | Recall | Precision | F1 | PR-AUC | Missed scams | False alarms |
|---------|-------:|----------:|---:|-------:|-------------:|-------------:|
| Medium risk and above | 0.9161 | 0.6859 | 0.7844 | 0.9009 | 12 | 60 |
| High risk only | 0.8322 | 0.8151 | 0.8235 | 0.9009 | 24 | 27 |
| Medium and above, only ads whose description is not in training (2,827) | 0.9000 | 0.6429 | 0.7500 | 0.8704 | 12 | 60 |
| Baseline v0.1 | 0.9231 | 0.4731 | 0.6256 | 0.8041 | 11 | 147 |

The third row matters: 372 test ads repeat a description from training under another title, which flatters the first two rows.

**Baseline v0.1 in detail** (notebook 05):

| Metric | Value |
|--------|------:|
| Accuracy | 0.9506 |
| Precision (fraud) | 0.4731 |
| Recall (fraud) | **0.9231** |
| F1 (fraud) | 0.6256 |
| ROC-AUC | 0.9836 |
| PR-AUC | 0.8041 |

Confusion matrix `[[TN, FP], [FN, TP]]` = `[[2909, 147], [11, 132]]`

The baseline comes from notebook 05; the v1.0.0 numbers come from `python -m src.train` (`models/metrics.json`). Do not replace them with invented values.

---

## Why this problem matters

Employment scams waste applicants’ time, steal personal data, and sometimes extract money via “fees” or fake onboarding. Automated screening can flag suspicious patterns in text and structured fields—but must be evaluated carefully under **class imbalance** (scams are rare).

Accuracy alone is misleading: a model that always predicts “legitimate” scores ~95% accuracy while catching **zero** scams.

---

## Dataset: EMSCAD

**Employment Scam Aegean Dataset (EMSCAD)** — real job ads with manual fraud labels.

| Item | Detail |
|------|--------|
| Source paper | Vidros S., Kolias C., Kambourakis G., Akoglu L. *Automatic Detection of Online Recruitment Frauds: Characteristics, Methods, and a Public Dataset.* Future Internet 2017, 9(1), 6. [DOI](https://doi.org/10.3390/fi9010006) |
| Recommended download | [Kaggle — Real/Fake Job Posting Prediction](https://www.kaggle.com/datasets/shivamb/real-or-fake-fake-jobposting-prediction) (`fake_job_postings.csv`) |
| Local path used here | `data/raw/jobs.csv` |
| Raw size | **17,880** ads × **18** columns |
| Raw labels | 17,014 legitimate · **866** fraudulent (**~4.84%**) |
| Period / origin | ~2012–2014 Workable postings (University of the Aegean release) |

### Schema (main fields)

`job_id`, `title`, `location`, `department`, `salary_range`, `company_profile`, `description`, `requirements`, `benefits`, `telecommuting`, `has_company_logo`, `has_questions`, `employment_type`, `required_experience`, `required_education`, `industry`, `function`, **`fraudulent`**

### Dataset limitations

- Older ads may not match **2026** scam language or remote-work norms  
- Platform / geography bias (Workable-centric)  
- Authors note possible rare mislabels  
- Heavy missingness (e.g. salary often absent) — **missing ≠ fraudulent**  
- Original host `emscad.samos.aegean.gr` is generally offline; use the Kaggle mirror and cite the paper  

---

## Method overview

```text
Raw EMSCAD CSV
    → cleaning + text-key deduplication
    → combined text (title, profile, description, requirements, benefits)
    → TF-IDF (unigrams + bigrams)
    → structured flags & lengths + one-hot categoricals
    → stratified train/test split (fit vectorizer/encoder on train only)
    → compare 5 models with 5-fold CV on the training part (PR-AUC)
    → choose two thresholds from out-of-fold training scores
    → score the test part once
    → SHAP explanations → FastAPI → Next.js
```

### Feature design

Version 1.0.0 keeps the baseline's features (listed below) with these changes: 20,000 TF-IDF terms with sublinear term counts, log-scaled lengths, all features scaled to 0–1, stronger removal of HTML/Word residue, and whole-word matching for suspicious terms (before, “fee” also matched “coffee” and “feedback”).

Baseline v0.1:

**Text:** TF-IDF, `ngram_range=(1,2)`, `min_df=2`, `max_df=0.95`, `max_features=5000`

**Meta / engineered:**

- `telecommuting`, `has_company_logo`, `has_questions`
- `has_salary`, `has_company_profile`
- `desc_len`, `profile_len`, `req_len`
- `suspicious_term_count` (small transparent lexicon)

**Categorical (one-hot):** `employment_type`, `required_experience`

**Matrix size after merge:** 5,023 features  
**Split:** 12,794 train / 3,199 test · fraud rate ≈ 0.0447 both sides

### EDA insights that shaped features

- Ads **without a company logo** show a much higher empirical fraud rate (~15.9% vs ~2.0%)  
- Fraudulent ads more often lack a meaningful `company_profile` (median length 0 after empty fill)  
- Missing `salary_range` is **more common among legitimate** ads — not used as a direct “scam rule”  

---

## Repository structure

```text
intelligent-job-scam-detection/
├── data/
│   ├── raw/jobs.csv
│   └── processed/jobs_clean.csv
├── notebooks/
│   ├── 01_data_exploration.ipynb
│   ├── 02_data_cleaning.ipynb
│   ├── 03_nlp_preprocessing.ipynb
│   ├── 04_feature_engineering.ipynb
│   ├── 05_model_training.ipynb      # baseline v0.1
│   ├── 06_model_evaluation.ipynb    # model comparison, thresholds, errors
│   └── 07_shap_explainability.ipynb
├── models/                  # joblib + metrics (gitignored; regenerate)
├── src/                     # preprocessing, features, red flags, train, evaluate, explain, predict
├── backend/                 # FastAPI app
├── frontend/                # Next.js dashboard
├── tests/                   # pytest: ML code and API
├── docs/                    # architecture, presentation outline
├── PROJECT_STATUS.md        # detailed handoff / progress log
├── requirements.txt
└── README.md
```

---

## Quick start

Needs Python 3.12+ and Node.js 20.9+.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python -m src.train                          # one to two minutes; writes models/
python -m pytest                             # optional
uvicorn backend.main:app --port 8000         # API, docs at /docs
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev                                  # http://localhost:3000
```

If a port is taken, pick others: `uvicorn backend.main:app --port 8100`, then
`BACKEND_URL=http://127.0.0.1:8100 npm run dev -- -p 3100`.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design and API, and
[docs/PRESENTATION.md](docs/PRESENTATION.md) for a slide outline.

---

## Detailed setup (Fedora / Linux)

### 1. Clone and create a virtual environment

```bash
cd intelligent-job-scam-detection
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 2. Dataset

Both CSV files are in the repository, so you can skip this step. To fetch the raw file yourself:

1. Download EMSCAD from Kaggle (`fake_job_postings.csv` or equivalent).  
2. Save as:

```bash
# example if the file is in Downloads
mv ~/Downloads/fake_job_postings.csv data/raw/jobs.csv
# or keep whatever local name you use — notebooks currently expect jobs.csv
ls -lh data/raw/jobs.csv
```

### 3. Register a Jupyter kernel (VS Code)

```bash
source .venv/bin/activate
python -m pip install ipykernel
python -m ipykernel install --user --name job-scam-venv --display-name 'Python job-scam-venv'
```

In VS Code: **Select Kernel** → `Python job-scam-venv` (path must contain `.venv`).

Verify:

```python
import sys
print(sys.executable)  # must include .../intelligent-job-scam-detection/.venv/...
```

---

## Reproduce the baseline experiment

Run notebooks in order (or jump to `05`, which is self-contained):

| Notebook | Purpose |
|----------|---------|
| `01_data_exploration.ipynb` | Shape, missingness, class balance, EDA plots |
| `02_data_cleaning.ipynb` | Cleaning and removal of repeated ads |
| `03_nlp_preprocessing.ipynb` | TF-IDF exploration |
| `04_feature_engineering.ipynb` | Combined features + leakage-safe split |
| `05_model_training.ipynb` | Train LR, metrics, save `scam_detector_lr.joblib` |
| `06_model_evaluation.ipynb` | Model comparison, thresholds, errors (after `python -m src.train`) |
| `07_shap_explainability.ipynb` | SHAP, checked against the SHAP library (after `python -m src.train`) |

Cleaning was executed successfully and produced `data/processed/jobs_clean.csv` (15,993 rows after removing 1,887 text-key duplicates).

### Load the baseline artifact

```python
import joblib

artifact = joblib.load("models/scam_detector_lr.joblib")
print(artifact["model_name"], artifact["model_version"])
print(artifact["metrics"])
```

Because `models/` is gitignored, regenerate with `05_model_training.ipynb` after cloning.

---

## How to read the baseline metrics

| Outcome | Meaning in this product |
|---------|-------------------------|
| **False negative (FN)** | A scam is labeled legitimate → applicant at risk |
| **False positive (FP)** | A legitimate job is flagged → caution / friction |
| **Recall (fraud)** | Fraction of real scams caught — prioritized by `class_weight="balanced"` |
| **Precision (fraud)** | Fraction of fraud flags that are correct — currently moderate (~0.47) |
| **PR-AUC** | Prefer over accuracy under imbalance |

The baseline favors **catching scams** (high recall) at the cost of more false alarms. That tradeoff is intentional and should be discussed in any academic defense.

---

## Roadmap

- [x] Dataset acquisition & inspection  
- [x] EDA and imbalance analysis  
- [x] Cleaning & deduplication  
- [x] TF-IDF + structured features  
- [x] Leakage-safe evaluation protocol  
- [x] Logistic Regression baseline + saved metrics  
- [x] Model comparison (Naive Bayes, Random Forest, Gradient Boosting)  
- [x] SHAP global / local explanations  
- [x] Refactor inference into `src/`  
- [x] FastAPI (`/health`, `/model-info`, `/predict`)  
- [x] Next.js dashboard (analyze, results, explainability, performance)  
- [x] Tests, architecture diagram, presentation outline  
- [x] Phrase checks with quotes, API limits and error format, redesign with original 3D pictures  

See **`PROJECT_STATUS.md`** for a full handoff log.

---

## Technology stack

**ML / data:** Python, Pandas, NumPy, Matplotlib, Seaborn, scikit-learn, TF-IDF, Joblib, SHAP  

**Backend:** FastAPI, Pydantic  

**Frontend:** Next.js, TypeScript, Tailwind CSS, Recharts, Lucide  

---

## Academic integrity notes

- Cite EMSCAD / Vidros et al. (2017) and the Kaggle mirror used for download  
- Report **executed** metrics only  
- Fit vectorizers and encoders on **training data only**  
- Discuss limitations, bias, and the age of EMSCAD  
- Never present the tool as legal or definitive fraud proof  

---

## License & data

Code in this repository is for educational / research use unless otherwise specified.  
EMSCAD redistribution follows the terms of the source you download from (Kaggle mirror currently lists CC0; confirm on the page you use). The CSV files are committed here; remove them if your course policy prefers a download step.

---

## Acknowledgements

- University of the Aegean / EMSCAD authors (Vidros, Kolias, Kambourakis, Akoglu)  
- Workable (original posting platform referenced in the paper)  
- Kaggle community mirrors that keep the dataset accessible  

---

## Contact / course use

Designed as a university Machine Learning engineering project: reproducible notebooks, honest imbalanced-classification evaluation, and a clear path from research prototype to API + UI.
