import numpy as np
import pandas as pd
import pytest

from src.evaluate import best_threshold, fraud_metrics
from src.features import FeatureBuilder, find_suspicious_terms, prepare_frame
from src.predict import describe
from src.preprocessing import clean_dataset, clean_text, model_text


def job(**kw):
    base = dict(title="Engineer", company_profile="Acme builds software", description="Build web apps",
                requirements="Python", benefits="", salary_range=None, employment_type="Full-time",
                required_experience=None, telecommuting=0, has_company_logo=1, has_questions=0,
                location="", department="", fraudulent=0)
    return {**base, **kw}


def test_clean_text():
    assert clean_text("<p>Hi&nbsp;&amp;  bye</p>") == "Hi & bye"
    assert clean_text(None) == clean_text(float("nan")) == ""


def test_model_text_removes_css_and_normalises_tokens():
    out = model_text("mso-style-name 0in 4pt apply #URL_ab12# now")
    assert out == "apply urltoken now"


def test_real_contact_details_match_masked_ones():
    real = model_text("Mail hr@acme.co.uk or see https://acme.com/jobs?id=1 or call +1 (555) 010-9999 today")
    assert real == model_text("Mail #EMAIL_a1# or see #URL_b2# or call #PHONE_c3# today")
    assert model_text("Pay 40000 - 50000, start 2014-05-01") == "Pay 40000 - 50000, start 2014-05-01"


def test_dedupe_keeps_first():
    out = clean_dataset(pd.DataFrame([job(), job(benefits="x"), job(title="Other")]))
    assert len(out) == 2 and out["has_salary"].tolist() == [0, 0]


def test_suspicious_terms_are_whole_words():
    assert find_suspicious_terms("coffee and feedback") == []
    assert find_suspicious_terms("Pay a Registration Fee") == ["fee", "registration fee"]


def test_missing_and_empty_values_match():
    a = prepare_frame(pd.DataFrame([job(salary_range=None, company_profile=None)]))
    b = prepare_frame(pd.DataFrame([job(salary_range="", company_profile="")]))
    pd.testing.assert_frame_equal(a, b)
    assert a["has_company_profile"].iloc[0] == 0 and a["required_experience"].iloc[0] == "Unknown"


def test_builder_shape_and_unseen_category():
    X = prepare_frame(pd.DataFrame([job(), job(title="Baker", description="Bake web bread")] * 3))
    builder = FeatureBuilder().fit(X)
    out = builder.transform(prepare_frame(pd.DataFrame([job(employment_type="Alien")])))
    assert out.shape == (1, len(builder.get_feature_names_out()))
    assert out.min() >= 0


def test_describe():
    assert describe("meta:has_company_logo", 0) == "No company logo"
    assert describe("meta:profile_len", 0) == "No company profile text"
    assert describe("cat:required_experience_Unknown") == "Experience not stated"
    assert describe("text:urltoken") == "Contains a web link"
    assert describe("text:data entry") == "“data entry”"


def test_metrics():
    y, p = [0, 0, 1, 1], [0.1, 0.6, 0.7, 0.9]
    assert best_threshold(y, p, beta=1) == pytest.approx(0.7)
    m = fraud_metrics(y, np.array(p), 0.5)
    assert m["confusion_matrix"] == [[1, 1], [0, 2]] and m["recall_fraud"] == 1


def test_thousands_get_a_readable_label():
    """TF-IDF splits "60,000" into "60" and "000"; "000" alone means nothing to a reader."""
    from src.predict import describe
    assert describe("text:000") == "Amounts such as “10,000”"
