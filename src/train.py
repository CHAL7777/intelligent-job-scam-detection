"""Compare models with cross-validation on the training split, then test once.

    python -m src.train

The 20% test split (random_state=42) is the one the notebook baseline used. The
winning model and both decision thresholds are chosen from out-of-fold training
scores, so the test split never influences a choice.
"""
from __future__ import annotations

import json
import time
from datetime import date

import joblib
import numpy as np
import sklearn
from joblib import Parallel, delayed
from sklearn.base import clone
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.feature_selection import SelectKBest, chi2
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import FunctionTransformer

from src.evaluate import best_threshold, curves, fraud_metrics
from src.explain import global_importance
from src.features import FeatureBuilder, prepare_frame
from src.red_flags import CHECKS, find_red_flags
from src.preprocessing import MODELS_DIR, load_clean

SEED = 42
MODEL_VERSION = "1.0.0"
BASELINE_V01 = {  # executed result of notebooks/05_model_training.ipynb
    "accuracy": 0.9506, "precision_fraud": 0.4731, "recall_fraud": 0.9231, "f1_fraud": 0.6256,
    "roc_auc": 0.9836, "pr_auc": 0.8041, "threshold": 0.5, "confusion_matrix": [[2909, 147], [11, 132]],
}


def to_dense(X):
    return X.toarray()


def candidates() -> dict:
    lr = dict(max_iter=2000, class_weight="balanced", random_state=SEED)
    return {
        "logistic_regression": LogisticRegression(alpha=1.0, **lr),
        "logistic_regression_light": LogisticRegression(alpha=0.1, **lr),
        "naive_bayes": MultinomialNB(alpha=0.05),
        "random_forest": RandomForestClassifier(
            300, class_weight="balanced_subsample", min_samples_leaf=2, n_jobs=2, random_state=SEED),
        # Histogram boosting needs dense input, so keep the 400 strongest features.
        "gradient_boosting": make_pipeline(
            SelectKBest(chi2, k=400), FunctionTransformer(to_dense, accept_sparse=True),
            HistGradientBoostingClassifier(class_weight="balanced", random_state=SEED)),
    }


def split(df):
    idx = np.arange(len(df))
    return train_test_split(idx, test_size=0.2, random_state=SEED, stratify=df["fraudulent"])


def trait_shares(df, X) -> list[dict]:
    """How common simple traits are in scam and in legitimate ads (whole dataset)."""
    fraud = df["fraudulent"].to_numpy() == 1
    traits = {
        "No company logo": X["has_company_logo"] == 0,
        "No company profile": X["has_company_profile"] == 0,
        "No screening questions": X["has_questions"] == 0,
        "Experience level not stated": X["required_experience"] == "Unknown",
        "Salary range given": X["has_salary"] == 1,
        "Remote work offered": X["telecommuting"] == 1,
    }
    return [{"label": k, "scam_share": round(float(v[fraud].mean()), 4),
             "legitimate_share": round(float(v[~fraud].mean()), 4)} for k, v in traits.items()]


def check_rates(flag_ids: list[set], fraud: np.ndarray) -> list[dict]:
    out = []
    for check in CHECKS:
        hit = np.array([check.id in ids for ids in flag_ids])
        out.append({"id": check.id, "title": check.title, "severity": check.severity,
                    "scam_ads": int(hit[fraud].sum()), "legitimate_ads": int(hit[~fraud].sum())})
    return out


def _score_fold(X, y, fit_idx, val_idx):
    builder = FeatureBuilder().fit(X.iloc[fit_idx])
    A, B = builder.transform(X.iloc[fit_idx]), builder.transform(X.iloc[val_idx])
    return val_idx, {name: clone(m).fit(A, y[fit_idx]).predict_proba(B)[:, 1]
                     for name, m in candidates().items()}


def main() -> None:
    start = time.time()
    df = load_clean()
    X, y = prepare_frame(df), df["fraudulent"].to_numpy(int)
    tr, te = split(df)
    Xtr, ytr, Xte, yte = X.iloc[tr], y[tr], X.iloc[te], y[te]
    print(f"data ready: {len(tr)} train / {len(te)} test ({time.time() - start:.0f}s)", flush=True)

    folds = StratifiedKFold(5, shuffle=True, random_state=SEED).split(Xtr, ytr)
    results = Parallel(n_jobs=5, verbose=5)(delayed(_score_fold)(Xtr, ytr, a, b) for a, b in folds)
    oof = {name: np.zeros(len(tr)) for name in candidates()}
    fold_ap = {name: [] for name in oof}
    for val_idx, scores in results:
        for name, s in scores.items():
            oof[name][val_idx] = s
            fold_ap[name].append(average_precision_score(ytr[val_idx], s))
    print(f"cross-validation done ({time.time() - start:.0f}s)", flush=True)

    builder = FeatureBuilder().fit(Xtr)
    A, B = builder.transform(Xtr), builder.transform(Xte)
    comparison, fitted, test_scores = [], {}, {}
    for name, model in candidates().items():
        fitted[name] = clone(model).fit(A, ytr)
        test_scores[name] = fitted[name].predict_proba(B)[:, 1]
        threshold = best_threshold(ytr, oof[name], beta=2)
        row = {
            "name": name,
            "cv_pr_auc_mean": round(float(np.mean(fold_ap[name])), 4),
            "cv_pr_auc_std": round(float(np.std(fold_ap[name])), 4),
            "test": fraud_metrics(yte, test_scores[name], threshold),
        }
        comparison.append(row)
        print(name, json.dumps(row), flush=True)

    best = max(comparison, key=lambda r: r["cv_pr_auc_mean"])["name"]
    model, proba = fitted[best], test_scores[best]
    review = best_threshold(ytr, oof[best], beta=2)
    high = max(review, best_threshold(ytr, oof[best], beta=1))

    # Robustness: some ads repeat a description under a new title, so they can land
    # on both sides of the split. Re-score without those test rows.
    seen = set(df.iloc[tr]["description"])
    fresh = ~df.iloc[te]["description"].isin(seen).to_numpy()

    report = {
        "model_name": best, "model_version": MODEL_VERSION, "trained_on": date.today().isoformat(),
        "dataset": {"name": "EMSCAD", "rows": len(df), "fraud": int(y.sum()),
                    "train": len(tr), "test": len(te), "features": int(A.shape[1])},
        "selection": "highest mean PR-AUC in 5-fold cross-validation on the training split",
        "thresholds": {"review": round(review, 4), "high": round(high, 4)},
        "metrics": fraud_metrics(yte, proba, review),
        "metrics_high_threshold": fraud_metrics(yte, proba, high),
        "metrics_unseen_descriptions": {"rows": int(fresh.sum()), "removed": int((~fresh).sum()),
                                        **fraud_metrics(yte[fresh], proba[fresh], review)},
        "baseline_v0_1": BASELINE_V01,
        "comparison": comparison,
        "curves": curves(yte, proba),
    }
    # Effect of the rule checks: a critical one lifts a low result to medium.
    flags = [find_red_flags(job) for job in df.to_dict("records")]
    ids = [{f["id"] for f in found} for found in flags]
    critical = np.array([any(f["severity"] == "critical" for f in found) for found in flags])
    lifted = np.where(critical[te], np.maximum(proba, review), proba)
    report["metrics_with_checks"] = {k: v for k, v in fraud_metrics(yte, lifted, review).items()
                                     if k not in ("roc_auc", "pr_auc")}
    report["check_rates"] = check_rates(ids, y == 1)
    report["traits"] = trait_shares(df, X)
    # Ads with fewer known words than 99% of the training ads get a "limited text" note.
    vocabulary = len(builder.vectorizer_.vocabulary_)
    report["min_terms"] = int(np.percentile(np.diff(A[:, :vocabulary].indptr), 1))

    background = np.asarray(A.mean(axis=0)).ravel()
    names = builder.get_feature_names_out()
    report["global_importance"] = global_importance(model, B, names, background)

    MODELS_DIR.mkdir(exist_ok=True)
    joblib.dump({"model": model, "builder": builder, "background": background,
                 "report": report, "sklearn_version": sklearn.__version__}, MODELS_DIR / "scam_detector.joblib", compress=3)
    np.savez_compressed(MODELS_DIR / "test_predictions.npz", index=te, y=yte,
                        **{f"proba_{k}": v for k, v in test_scores.items()})
    (MODELS_DIR / "metrics.json").write_text(json.dumps(report, indent=2))
    print("best:", best, json.dumps(report["metrics"]), json.dumps(report["metrics_high_threshold"]))
    print("with checks:", json.dumps(report["metrics_with_checks"]), json.dumps(report["check_rates"]))
    print("traits:", json.dumps(report["traits"]), "min terms:", report["min_terms"])
    print("unseen descriptions:", json.dumps(report["metrics_unseen_descriptions"]))
    print(f"saved to {MODELS_DIR} ({time.time() - start:.0f}s)")


if __name__ == "__main__":
    main()
