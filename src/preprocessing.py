"""Cleaning shared by training and inference, so both see identical text."""
from __future__ import annotations

import html
import re
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW_CSV = ROOT / "data" / "raw" / "jobs.csv"
CLEAN_CSV = ROOT / "data" / "processed" / "jobs_clean.csv"
MODELS_DIR = ROOT / "models"

TEXT_COLS = ["title", "company_profile", "description", "requirements", "benefits"]
DEDUPE_COLS = ["title", "company_profile", "description", "requirements"]
OTHER_TEXT_COLS = ["location", "department"]

# Repeats are bounded: open-ended ones made matching quadratic, so one long ad of
# digits or dots could occupy the server for seconds.
_TAG = re.compile(r"<[^>]{1,2000}>")
# EMSCAD replaces links/emails/phones with tokens like #URL_ab12...#
_ANON = re.compile(r"#(URL|EMAIL|PHONE)_[0-9a-f]+#", re.I)
# Ads pasted by users contain the real thing, so map it to the same tokens.
_EMAIL = re.compile(r"(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,5}\b")
_URL = re.compile(r"(?<!\w)(?:https?://|www\.)\S{1,2000}", re.I)
_PHONE = re.compile(r"(?:\+\d[\d\s().-]{7,20}\d|\(\d{3}\)\s?\d{3}[\s.-]?\d{4}|\b\d{3}[.-]\d{3}[.-]\d{4}\b)")
# Word/CSS residue such as "0in", "4pt", "mso-style-name"
_CSS = re.compile(r"(?:(?<![\w.])(?:\d{0,6}\.)?\d{1,6}(?:in|pt|px|em)|\bmso(?:-[\w-]{1,80})?)\b", re.I)
_SPACE = re.compile(r"\s+")


def clean_text(value) -> str:
    """Strip tags and entities and normalise whitespace; missing becomes ''."""
    if value is None or pd.isna(value):
        return ""
    text = _TAG.sub(" ", html.unescape(str(value)))
    return _SPACE.sub(" ", text).strip()


def model_text(value: str) -> str:
    """Extra normalisation applied only to the text given to TF-IDF."""
    text = _ANON.sub(lambda m: f" {m.group(1).lower()}token ", value)
    for pattern, token in ((_EMAIL, "emailtoken"), (_URL, "urltoken"), (_PHONE, "phonetoken")):
        text = pattern.sub(f" {token} ", text)
    return _SPACE.sub(" ", _CSS.sub(" ", text)).strip()


def clean_dataset(raw: pd.DataFrame) -> pd.DataFrame:
    """Drop repeated ads (same text key, keep first), clean text, add flags."""
    key = raw[DEDUPE_COLS].fillna("").astype(str).agg(" || ".join, axis=1)
    df = raw.loc[~key.duplicated()].copy()
    for col in TEXT_COLS + OTHER_TEXT_COLS:
        df[col] = df[col].map(clean_text)
    df["has_salary"] = df["salary_range"].notna().astype(int)
    df["has_company_profile"] = (df["company_profile"].str.len() > 0).astype(int)
    return df.reset_index(drop=True)


def load_clean() -> pd.DataFrame:
    """Clean the raw CSV in memory (raw is the single source of truth)."""
    if not RAW_CSV.exists():
        raise FileNotFoundError(f"{RAW_CSV} is missing; see data/README.md")
    return clean_dataset(pd.read_csv(RAW_CSV))


if __name__ == "__main__":
    cleaned = load_clean()
    CLEAN_CSV.parent.mkdir(parents=True, exist_ok=True)
    cleaned.to_csv(CLEAN_CSV, index=False)
    print(f"{CLEAN_CSV}: {cleaned.shape}, fraud={int(cleaned['fraudulent'].sum())}")
