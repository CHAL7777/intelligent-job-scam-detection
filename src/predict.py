"""Load the trained artifact and score single job ads."""
from __future__ import annotations

import logging
from pathlib import Path

import joblib
import pandas as pd
import sklearn

from src.explain import contributions
from src.features import FLAG_COLS, find_suspicious_terms, prepare_frame
from src.preprocessing import MODELS_DIR, TEXT_COLS, clean_text
from src.red_flags import find_red_flags

log = logging.getLogger("uvicorn.error")
ARTIFACT = MODELS_DIR / "scam_detector.joblib"
FIELDS = [
    "title", "company_profile", "description", "requirements", "benefits", "salary_range",
    "employment_type", "required_experience", "telecommuting", "has_company_logo", "has_questions",
]
_FLAG_TEXT = {
    "telecommuting": ("Remote work offered", "Not marked as remote"),
    "has_company_logo": ("Company logo present", "No company logo"),
    "has_questions": ("Has screening questions", "No screening questions"),
    "has_salary": ("Salary range given", "No salary range"),
    "has_company_profile": ("Company profile present", "No company profile"),
}
_EMPTY_TEXT = {
    "desc_len": "No description text", "profile_len": "No company profile text",
    "req_len": "No requirements text", "suspicious_term_count": "No watch-list phrases",
}
_TOKEN_TEXT = {"000": "Amounts such as “10,000”", "urltoken": "Contains a web link", "emailtoken": "Contains an email address",
               "phonetoken": "Contains a phone number"}
_OTHER_TEXT = {
    "desc_len": "Description length", "profile_len": "Company profile length",
    "req_len": "Requirements length", "suspicious_term_count": "Watch-list phrases",
}


def describe(name: str, value: float | None = None) -> str:
    """Readable label for a feature; pass value to describe one specific ad."""
    kind, _, key = name.partition(":")
    if kind == "text":
        return _TOKEN_TEXT.get(key, f"“{key}”")
    if kind == "meta":
        if key in FLAG_COLS:
            present, absent = _FLAG_TEXT[key]
            return absent if value == 0 else present
        return _EMPTY_TEXT[key] if value == 0 else _OTHER_TEXT[key]
    for prefix, label in (("employment_type_", "Employment type"), ("required_experience_", "Experience")):
        if key.startswith(prefix):
            return f"{label}: {key.removeprefix(prefix)}".replace(": Unknown", " not stated")
    return key


class Detector:
    def __init__(self, path: Path = ARTIFACT):
        if not Path(path).exists():
            raise FileNotFoundError(f"{path} is missing; run `python -m src.train`")
        artifact = joblib.load(path)
        missing = {"model", "builder", "background", "report", "sklearn_version"} - set(artifact)
        if missing or "min_terms" not in artifact["report"]:
            raise ValueError(f"{path} was saved by an older version; run `python -m src.train`")
        if artifact["sklearn_version"] != sklearn.__version__:
            log.warning("model was trained with scikit-learn %s, running %s; retrain if scores look wrong",
                        artifact["sklearn_version"], sklearn.__version__)
        self.model, self.builder = artifact["model"], artifact["builder"]
        self.background, self.report = artifact["background"], artifact["report"]
        self.names = self.builder.get_feature_names_out()
        self.index = {str(name): i for i, name in enumerate(self.names)}
        self.vocabulary_size = len(self.builder.vectorizer_.vocabulary_)

    def predict(self, job: dict, top: int = 10) -> dict:
        return self.predict_many([job], top)[0]

    def predict_many(self, jobs: list[dict], top: int = 10) -> list[dict]:
        X = self.builder.transform(prepare_frame(pd.DataFrame([{f: j.get(f) for f in FIELDS} for j in jobs])))
        scores = self.model.predict_proba(X)[:, 1]
        return [self._result(job, X[i], float(scores[i]), top) for i, job in enumerate(jobs)]

    def _result(self, job: dict, x, score: float, top: int) -> dict:
        limits = self.report["thresholds"]
        level = "high" if score >= limits["high"] else "medium" if score >= limits["review"] else "low"
        red_flags = find_red_flags(job)
        raised = level == "low" and any(f["severity"] == "critical" for f in red_flags)
        if raised:
            level = "medium"
        return {
            "prediction": "potentially_fraudulent" if level != "low" else "likely_legitimate",
            "risk_level": level,
            "raised_by_checks": raised,
            "probabilities": {"fraudulent": round(score, 4), "legitimate": round(1 - score, 4)},
            "thresholds": limits,
            "factors": self._factors(x, top, " ".join(clean_text(job.get(f)) for f in TEXT_COLS)),
            "red_flags": red_flags,
            "limited_text": int((x.indices < self.vocabulary_size).sum()) < self.report["min_terms"],
            "model_name": self.report["model_name"],
            "model_version": self.report["model_version"],
        }

    def _factors(self, x, top: int, text: str) -> list[dict]:
        shap_values, row = contributions(self.model, x, self.background)[0], x.toarray()[0]
        # Profile presence and profile length say the same thing to a reader: show their sum once.
        present, length = self.index["meta:has_company_profile"], self.index["meta:profile_len"]
        shap_values[present] += shap_values[length]
        shap_values[length] = 0
        factors = []
        for i in abs(shap_values).argsort()[::-1]:
            name = str(self.names[i])
            # Skip words and categories the ad does not contain: true but unhelpful.
            if row[i] == 0 and not name.startswith("meta:"):
                continue
            if shap_values[i] == 0 or len(factors) == top:
                break
            factors.append({
                "feature": name, "label": self._label(name, float(row[i]), float(self.background[i]), text),
                "contribution": round(float(shap_values[i]), 4),
                "direction": "fraud" if shap_values[i] > 0 else "legitimate",
            })
        return factors

    @staticmethod
    def _label(name: str, value: float, average: float, text: str) -> str:
        """Like describe(), but specific to this ad."""
        if value and name in ("meta:desc_len", "meta:req_len"):
            part = "description" if name == "meta:desc_len" else "requirements"
            return f"{'Short' if value < average else 'Long'} {part}"
        if value and name == "meta:suspicious_term_count":
            return "Phrases like " + ", ".join(f"“{t}”" for t in find_suspicious_terms(text)[:2])
        return describe(name, value)
