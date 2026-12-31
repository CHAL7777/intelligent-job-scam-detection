"""SHAP attributions for whichever model was selected.

Linear models use the closed form coef * (x - mean), which is exactly what
shap.LinearExplainer returns with independent features (notebook 07 checks this).
Tree models use shap.TreeExplainer. A positive value pushes towards fraud.
"""
from __future__ import annotations

from functools import lru_cache

import numpy as np


@lru_cache(maxsize=2)
def _tree_explainer(model):
    import shap  # slow to import and only needed for tree models

    return shap.TreeExplainer(model)


def contributions(model, X, background: np.ndarray) -> np.ndarray:
    if hasattr(model, "coef_"):
        return (X.toarray() - background) * model.coef_[0]
    if hasattr(model, "estimators_"):
        values = np.asarray(_tree_explainer(model).shap_values(X.toarray(), check_additivity=False))
        return values[..., 1] if values.ndim == 3 and values.shape[-1] == 2 else values[-1]
    raise TypeError(f"no explainer for {type(model).__name__}")


def global_importance(model, X, names, background, top: int = 25, sample: int = 300) -> list[dict]:
    """Mean |SHAP| over a fixed sample; direction is the sign when the feature is high."""
    rows = np.random.default_rng(42).choice(X.shape[0], min(sample, X.shape[0]), replace=False)
    S = X[np.sort(rows)]
    values, dense = contributions(model, S, background), S.toarray()
    strength = np.abs(values).mean(axis=0)
    out = []
    for i in np.argsort(strength)[::-1][:top]:
        cov = float(np.cov(dense[:, i], values[:, i])[0, 1])
        out.append({"feature": str(names[i]), "importance": round(float(strength[i]), 5),
                    "direction": "fraud" if cov > 0 else "legitimate"})
    return out
