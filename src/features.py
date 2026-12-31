"""Feature building. Fit on training rows only, then reuse at inference."""
from __future__ import annotations

import re

import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix, hstack
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import MaxAbsScaler, OneHotEncoder

from src.preprocessing import TEXT_COLS, clean_text, model_text

FLAG_COLS = ["telecommuting", "has_company_logo", "has_questions", "has_salary", "has_company_profile"]
LENGTH_COLS = ["desc_len", "profile_len", "req_len"]
NUM_COLS = FLAG_COLS + LENGTH_COLS + ["suspicious_term_count"]
CAT_COLS = ["employment_type", "required_experience"]

SUSPICIOUS_TERMS = [
    "work from home", "no experience", "stipend", "wire transfer", "western union",
    "fee", "fees", "registration fee", "whatsapp", "quick money",
]
# Whole words only: a plain substring test for "fee" also hits "coffee" and "feedback".
_SUSPICIOUS = {t: re.compile(rf"\b{re.escape(t)}\b", re.I) for t in SUSPICIOUS_TERMS}


def find_suspicious_terms(text: str) -> list[str]:
    return [term for term, rx in _SUSPICIOUS.items() if rx.search(text)]


def prepare_frame(df: pd.DataFrame) -> pd.DataFrame:
    """Turn raw or cleaned job rows into the columns the builder expects."""
    parts = pd.DataFrame(index=df.index)
    for col in TEXT_COLS:
        parts[col] = df[col].map(clean_text) if col in df else ""
    out = pd.DataFrame(index=df.index)
    out["text"] = parts.agg(" ".join, axis=1).map(model_text)
    for col in ["telecommuting", "has_company_logo", "has_questions"]:
        out[col] = df[col].fillna(0).astype(float)
    out["has_salary"] = df["salary_range"].map(lambda v: float(bool(clean_text(v))))
    out["has_company_profile"] = (parts["company_profile"].str.len() > 0).astype(float)
    out["desc_len"] = np.log1p(parts["description"].str.len())
    out["profile_len"] = np.log1p(parts["company_profile"].str.len())
    out["req_len"] = np.log1p(parts["requirements"].str.len())
    out["suspicious_term_count"] = out["text"].map(lambda t: float(len(find_suspicious_terms(t))))
    for col in CAT_COLS:
        out[col] = df[col].map(clean_text).replace("", "Unknown")
    return out


class FeatureBuilder(BaseEstimator, TransformerMixin):
    """TF-IDF + scaled numeric/flag features + one-hot categoricals (all >= 0)."""

    def __init__(self, max_features: int = 20000):
        self.max_features = max_features

    def fit(self, X: pd.DataFrame, y=None):
        self.vectorizer_ = TfidfVectorizer(
            stop_words="english", ngram_range=(1, 2), min_df=2, max_df=0.95,
            max_features=self.max_features, sublinear_tf=True, dtype=np.float32,
        ).fit(X["text"])
        self.scaler_ = MaxAbsScaler().fit(X[NUM_COLS].to_numpy(float))
        self.encoder_ = OneHotEncoder(handle_unknown="ignore").fit(X[CAT_COLS])
        return self

    def transform(self, X: pd.DataFrame):
        return hstack([
            self.vectorizer_.transform(X["text"]),
            csr_matrix(self.scaler_.transform(X[NUM_COLS].to_numpy(float))),
            self.encoder_.transform(X[CAT_COLS]),
        ], dtype=np.float32).tocsr()

    def get_feature_names_out(self, input_features=None) -> np.ndarray:
        return np.concatenate([
            [f"text:{t}" for t in self.vectorizer_.get_feature_names_out()],
            [f"meta:{c}" for c in NUM_COLS],
            [f"cat:{c}" for c in self.encoder_.get_feature_names_out(CAT_COLS)],
        ]).astype(object)
