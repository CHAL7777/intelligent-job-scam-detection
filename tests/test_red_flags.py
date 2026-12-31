import time

import pytest

from src.preprocessing import clean_text, model_text
from src.red_flags import find_red_flags


def ids(text):
    return [f["id"] for f in find_red_flags({"title": "Job", "description": text})]


@pytest.mark.parametrize("text, expected", [
    ("Pay a small registration fee to secure your place.", "upfront_payment"),
    ("Buy your starter kit before day one.", "upfront_payment"),
    ("Please send your bank account details to HR.", "sensitive_details"),
    ("Email a copy of your passport to start.", "sensitive_details"),
    ("You will cash the checks and keep 10%.", "money_handling"),
    ("Your salary is paid weekly in bitcoin.", "money_handling"),
    ("Contact our manager on Telegram.", "chat_contact"),
    ("WhatsApp: +1 555 010 9999", "chat_contact"),
    ("Write to hiring.acme@gmail.com today", "free_email"),
    ("Earn $5,000 weekly from your sofa", "large_pay"),
    ("Earn 60,000 birr weekly from your sofa", "large_pay"),
    ("Salary: ETB 200,000 per month, no experience", "large_pay"),
    ("Up to Br. 10,000 a day", "large_pay"),
    ("200,000 ብር monthly", "large_pay"),
    ("Earn 9,000 birr working from home", "easy_money"),
    ("Quick money for everyone", "easy_money"),
    ("Apply at bit.ly/3xYz", "short_link"),
])
def test_flags_fire(text, expected):
    assert expected in ids(text)


@pytest.mark.parametrize("text", [
    "We never charge a registration fee.",
    "There is no application fee.",
    "The company will cover the application fee of $75.",
    "Our clients include WhatsApp, MoneyGram and Heartland Payment Systems.",
    "Write to jobs@acme.com and we will reply.",
    "The salary is $1,200 per week plus benefits.",
    "The salary is 18,000 birr per month plus benefits.",
    "Senior engineer, ETB 90,000 monthly.",
    "You will make 50 calls a day from home.",
    "You will review bank account data for our finance team.",
    "Do not send your bank account details by email.",
])
def test_honest_wording_is_not_flagged(text):
    assert ids(text) == []


def test_quote_shows_the_words_in_context():
    flag = find_red_flags({"title": "Clerk", "description": "x" * 5 + " word" * 30 + " Pay a registration fee now. " + "word " * 30})[0]
    quote = flag["quotes"][0]
    assert quote["match"].lower() == "registration fee"
    assert quote["before"].startswith("…") and quote["after"].endswith("…")
    assert flag["severity"] == "critical" and flag["advice"]


@pytest.mark.parametrize("hostile", ["1" * 20_000, "a." * 10_000, "<" * 20_000, "+1 " * 6_600, "mso-" * 5_000,
                                     "www." * 5_000, "pay " * 5_000, "$1,111" * 3_300, "1,111 birr" * 2_000, "br 1" * 5_000, "send " * 4_000, "a@" * 10_000])
def test_hostile_text_stays_fast(hostile):
    """These once took up to 6.5 seconds each."""
    start = time.perf_counter()
    model_text(clean_text(hostile))
    find_red_flags({"description": hostile})
    assert time.perf_counter() - start < 0.5
