"""Metrics for the fraud (positive) class."""
from __future__ import annotations

import numpy as np
from sklearn.metrics import (
    accuracy_score, average_precision_score, confusion_matrix, f1_score, fbeta_score,
    precision_recall_curve, precision_score, recall_score, roc_auc_score, roc_curve,
)


def fraud_metrics(y, proba, threshold: float) -> dict:
    y, proba = np.asarray(y), np.asarray(proba)
    pred = (proba >= threshold).astype(int)
    scores = {
        "accuracy": accuracy_score(y, pred),
        "precision_fraud": precision_score(y, pred, zero_division=0),
        "recall_fraud": recall_score(y, pred, zero_division=0),
        "f1_fraud": f1_score(y, pred, zero_division=0),
        "f2_fraud": fbeta_score(y, pred, beta=2, zero_division=0),
        "roc_auc": roc_auc_score(y, proba),
        "pr_auc": average_precision_score(y, proba),
    }
    return {
        **{k: round(float(v), 4) for k, v in scores.items()},
        "threshold": round(float(threshold), 4),
        "confusion_matrix": confusion_matrix(y, pred, labels=[0, 1]).tolist(),
    }


def best_threshold(y, proba, beta: float) -> float:
    """Threshold maximising F-beta. Only ever call this on training-fold scores."""
    p, r, t = precision_recall_curve(y, proba)
    p, r = p[:-1], r[:-1]
    f = (1 + beta**2) * p * r / np.maximum(beta**2 * p + r, 1e-12)
    return float(t[int(np.argmax(f))])


def curves(y, proba, points: int = 80) -> dict:
    """Down-sampled ROC and PR curves for the dashboard."""
    def thin(a, b, ka, kb):
        idx = np.unique(np.linspace(0, len(a) - 1, points).astype(int))
        return [{ka: round(float(a[i]), 4), kb: round(float(b[i]), 4)} for i in idx]

    fpr, tpr, _ = roc_curve(y, proba)
    prec, rec, _ = precision_recall_curve(y, proba)
    # The PR curve has one point per score; keep those where recall changes.
    keep = np.r_[True, np.diff(rec) != 0]
    return {"roc": thin(fpr, tpr, "fpr", "tpr"),
            "pr": thin(rec[keep][::-1], prec[keep][::-1], "recall", "precision")}
