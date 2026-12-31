"""Rule-based checks that run next to the model.

The model learned from 2012-2014 ads, so it can miss newer tricks. These checks look
for things a person can verify in the ad, and quote the words that triggered them.
`src/train.py` reports how often each one fires. EMSCAD scams rarely use these phrases, so
the data shows that the checks seldom fire on honest ads, not how many scams they catch.

Every pattern uses bounded repeats, so hostile input cannot make matching slow.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Callable, Iterator

from src.preprocessing import clean_text

FIELDS = ["title", "company_profile", "description", "requirements", "benefits", "salary_range"]
CONTEXT = 60  # characters of the ad quoted on each side of a match

_NEGATED = re.compile(r"\b(?:no|not|never|without|don['’]?t|do not|won['’]?t|will not|free of|zero|covers?|reimburses?)\b[^.!?]{0,30}$", re.I)


@dataclass(frozen=True)
class Check:
    id: str
    severity: str  # "critical" lifts a low result to medium; "warning" only informs
    title: str
    advice: str
    find: Callable[[str], Iterator[re.Match]]


def _pattern(source: str, negatable: bool = False):
    rx = re.compile(source, re.I)

    def find(text: str) -> Iterator[re.Match]:
        for match in rx.finditer(text):
            if negatable and _NEGATED.search(text[max(0, match.start() - 45):match.start()]):
                continue
            yield match
    return find


_AMOUNT = r"(\d{1,3}(?:,\d{3}){1,2}|\d{2,7})(?:\.\d{2})?\s?(k\b)?"
_PERIOD = r"\s{0,2}\+?\s{0,2}(?:/|per|a|an|every|each)?\s{0,2}(hour|hourly|hr|day|daily|week|weekly|wk{})\b"
_BIRR = r"(?:birr|etb|br\b\.?|ብር)"
_PAY = re.compile(r"(?:\$|£|€|usd\s?)\s?" + _AMOUNT + _PERIOD.replace("{}", ""), re.I)
_BIRR_PERIOD = _PERIOD.replace("{}", "|month|monthly")  # pay in Ethiopia is usually monthly
_PAY_BIRR = [re.compile(r"(?<!\w)" + _BIRR + r"\s?" + _AMOUNT + _BIRR_PERIOD, re.I),
             re.compile(r"(?<![\w,.])" + _AMOUNT + r"\s?" + _BIRR + _BIRR_PERIOD, re.I)]
_PAY_LIMIT = {"h": 150, "d": 1000, "w": 3000}
# Birr limits follow local pay, not the exchange rate: about four times the highest federal
# civil-service salary (39,000 birr a month since September 2025).
_BIRR_LIMIT = {"h": 1000, "d": 8000, "w": 40000, "m": 150000}


def _large_pay(text: str) -> Iterator[re.Match]:
    for pattern, limit in ((_PAY, _PAY_LIMIT), *((p, _BIRR_LIMIT) for p in _PAY_BIRR)):
        for match in pattern.finditer(text):
            amount = int(match[1].replace(",", "")) * (1000 if match[2] else 1)
            if amount >= limit[match[3][0].lower()]:
                yield match


_SECRET = (r"(?:bank(?:ing)? (?:account |login )?(?:details|information|info|number)|bank account|"
           r"account number|routing number|social security (?:number|card)|\bssn\b|"
           r"credit card (?:details|number|information)|debit card|online banking|"
           r"(?:copy|photo|scan) of your (?:id\b|passport|driver))")
_FREE_MAIL = r"(?:gmail|googlemail|yahoo|ymail|hotmail|outlook|live|aol|mail|gmx|proton|protonmail|yandex|zoho)"

CHECKS = [
    Check("upfront_payment", "critical", "Asks you to pay something",
          "Real employers do not charge you to apply, train or start. Do not pay.",
          _pattern(r"\b(?:registration|application|training|processing|enrol?lment|activation|onboarding|admin(?:istration)?|"
                   r"starter|start-up|startup|joining) (?:fee|fees|deposit)\b|"
                   r"\b(?:upfront|up-front|advance) (?:fee|payment|deposit)\b|"
                   r"\b(?:pay|send|transfer) (?:us |a |an |the |your )?(?:small |one[- ]time |refundable )?(?:fee|deposit)\b|"
                   r"\brefundable (?:fee|deposit)\b|\b(?:buy|purchase) (?:a |your |the )?(?:starter|training|start-up) (?:kit|pack|package)\b",
                   negatable=True)),
    Check("sensitive_details", "critical", "Asks for bank or identity details",
          "Share these only after a signed offer, through a channel you have verified yourself.",
          _pattern(r"\b(?:send|provide|submit|give|email|e-mail|share|forward|reply with|need|text)\b[^.!?]{0,50}?" + _SECRET, negatable=True)),
    Check("money_handling", "critical", "Wants you to move money or parcels",
          "Passing on payments or packages for a stranger can make you part of a crime.",
          _pattern(r"\b(?:via|through|by|using|use) (?:western union|money ?gram|wire transfer)\b|"
                   r"\b(?:cash|deposit) (?:the |our |a |your )?(?:cheque|check|cashier['’]?s check)s?\b|"
                   r"\b(?:your|personal) (?:own )?bank account to (?:receive|process|transfer|accept)|"
                   r"\b(?:re-?ship|forward|receive) (?:the )?(?:parcels|packages) (?:at|from|to) (?:your )?home\b|"
                   r"\b(?:paid|payment|pay|salary)\b[^.!?]{0,25}?\b(?:gift cards?|bitcoin|btc|crypto(?:currency)?|usdt)\b",
                   negatable=True)),
    Check("chat_contact", "warning", "Moves the conversation to a chat app",
          "Ask to continue through the company's own website or email domain.",
          _pattern(r"\b(?:on|via|through|by|using|over|to) (?:whats ?app|telegram|(?:google )?hangouts?|yahoo messenger|wechat|signal)\b|"
                   r"\b(?:whats ?app|telegram) ?(?:us|me|number|no\.?|chat|:|at\b|\+)|\bt\.me/[\w-]{1,60}|"
                   r"\btext (?:me|us|this number|the number) (?:at|on|to)\b")),
    Check("free_email", "warning", "Uses a free email address",
          "Look for an address at the company's own domain and check that domain yourself.",
          _pattern(r"(?<![\w.+-])[\w.+-]{1,64}@" + _FREE_MAIL + r"\.[a-z]{2,3}(?:\.[a-z]{2})?\b")),
    Check("large_pay", "warning", "Promises unusually high pay",
          "Compare the pay with similar jobs. Very high pay for simple work is a common lure.", _large_pay),
    Check("easy_money", "warning", "Promises easy money",
          "Be careful with ads that sell the income rather than describe the work.",
          _pattern(r"\b(?:easy|quick|fast) (?:money|cash)\b|\bunlimited (?:income|earnings?|earning potential)\b|"
                   r"\bget rich\b|\bbe your own boss\b|\bfinancial freedom\b|\bwork from home and (?:earn|make)\b|"
                   r"\b(?:earn|make) (?:up to )?(?:[$£€]\s?\d[\d,]{1,8}|" + _BIRR + r"\s?\d[\d,]{1,8}|\d[\d,]{1,8}\s?" + _BIRR + r")[^.!?]{0,20}?\bfrom home\b", negatable=True)),
    Check("short_link", "warning", "Hides where a link goes",
          "Do not open shortened links. Go to the company's website directly.",
          _pattern(r"\b(?:bit\.ly|tinyurl\.com|goo\.gl|t\.co|is\.gd|cutt\.ly|rebrand\.ly|forms\.gle)/[\w-]{1,60}")),
]


def _quote(text: str, match: re.Match) -> dict:
    start, end = max(0, match.start() - CONTEXT), min(len(text), match.end() + CONTEXT)
    before, after = text[start:match.start()], text[match.end():end]
    if start and " " in before:
        before = "…" + before.split(" ", 1)[1]
    if end < len(text) and " " in after:
        after = after.rsplit(" ", 1)[0] + "…"
    return {"before": before, "match": match.group(), "after": after}


def find_red_flags(job: dict, max_quotes: int = 2) -> list[dict]:
    """Checks that fired, most severe first, each with quotes from the ad."""
    texts = [t for t in (clean_text(job.get(field)) for field in FIELDS) if t]
    flags = []
    for check in CHECKS:
        quotes, seen = [], set()
        for text in texts:
            for match in check.find(text):
                key = match.group().lower()
                if key not in seen:
                    seen.add(key)
                    quotes.append(_quote(text, match))
                if len(quotes) == max_quotes:
                    break
            if len(quotes) == max_quotes:
                break
        if quotes:
            flags.append({"id": check.id, "severity": check.severity, "title": check.title,
                          "advice": check.advice, "quotes": quotes})
    return flags
