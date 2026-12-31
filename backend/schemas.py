from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from src.preprocessing import clean_text

MAX_BATCH = 25
LongText = Field(default="", max_length=20_000)
EmploymentType = Literal["Full-time", "Part-time", "Contract", "Temporary", "Other"]
Experience = Literal["Not Applicable", "Internship", "Entry level", "Associate",
                     "Mid-Senior level", "Director", "Executive"]


class JobPosting(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid", json_schema_extra={"example": {
        "title": "Data entry clerk",
        "description": "Work from home, no experience needed. Pay a small registration fee to start.",
    }})

    title: str = Field(min_length=2, max_length=300)
    description: str = Field(min_length=30, max_length=20_000)
    company_profile: str = LongText
    requirements: str = LongText
    benefits: str = LongText
    salary_range: str = Field(default="", max_length=100)
    employment_type: EmploymentType | None = None
    required_experience: Experience | None = None
    telecommuting: bool = False
    has_company_logo: bool = False
    has_questions: bool = False

    @field_validator("title", "description")
    @classmethod
    def has_readable_text(cls, value: str) -> str:
        # HTML-only or symbol-only input would pass the length check with nothing to score.
        if sum(c.isalpha() for c in clean_text(value)) < 2:
            raise ValueError("Must contain readable text")
        return value


class JobBatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    jobs: list[JobPosting] = Field(min_length=1, max_length=MAX_BATCH)


class Factor(BaseModel):
    feature: str
    label: str
    contribution: float
    direction: Literal["fraud", "legitimate"]


class Probabilities(BaseModel):
    fraudulent: float
    legitimate: float


class Thresholds(BaseModel):
    review: float
    high: float


class Quote(BaseModel):
    before: str
    match: str
    after: str


class RedFlag(BaseModel):
    id: str
    severity: Literal["critical", "warning"]
    title: str
    advice: str
    quotes: list[Quote]


class Prediction(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    prediction: Literal["likely_legitimate", "potentially_fraudulent"]
    risk_level: Literal["low", "medium", "high"]
    probabilities: Probabilities
    thresholds: Thresholds
    factors: list[Factor]
    red_flags: list[RedFlag]
    raised_by_checks: bool = Field(description="A critical check lifted the model's low result to medium")
    limited_text: bool = Field(description="The ad has few words the model knows, so the score is less reliable")
    model_name: str
    model_version: str
    disclaimer: str


class PredictionBatch(BaseModel):
    results: list[Prediction]
