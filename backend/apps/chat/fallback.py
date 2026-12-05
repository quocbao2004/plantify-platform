"""Keyword-based answer used only while Gemini is unavailable (no key, quota, provider error).

It reads simple criteria from the message so the customer still sees relevant products in stock.
"""

import re
import unicodedata
from decimal import Decimal

from apps.catalog.constants.choices import CareLevel, LightRequirement

from .catalog import find_candidates, find_named_plant, product_card
from .constants import COLOR_PART, COLOR_TERMS, COLOR_WORD, MAX_BUDGET, RESULT_LIMIT
from .text import normalize

UNAVAILABLE_REPLY = "Trợ lý AI đang tạm bận nên mình chưa trả lời được. Bạn thử lại sau ít phút nhé."
UNAVAILABLE_WITH_PRODUCTS = "Trợ lý AI đang tạm bận. Trong lúc chờ, đây là các sản phẩm phù hợp mình tìm được trong cửa hàng."

COLOR_PATTERN = re.compile(rf"\b(?:(?:{COLOR_PART}|cây|cay)\s+(?:(?:có|co)\s+)?(?:(?:màu|mau)\s+)?|(?:màu|mau)\s+)({COLOR_WORD})\b")
LIGHT_PHRASES = {
    LightRequirement.LOW_LIGHT: ("it sang", "thieu sang", "anh sang yeu", "thieu anh sang", "chiu bong"),
    LightRequirement.MEDIUM_LIGHT: ("gian tiep", "ban ram", "tan xa", "anh sang vua"),
    LightRequirement.BRIGHT_DIRECT: ("nang truc tiep", "nang manh", "nhieu nang", "chiu nang", "day nang"),
}
CARE_PHRASES = {
    CareLevel.EASY: ("de cham", "it cham", "moi bat dau", "nguoi moi"),
    CareLevel.MODERATE: ("cham trung binh", "do kho vua"),
    CareLevel.DIFFICULT: ("kho cham", "cham nang cao"),
}
PLACEMENT_PHRASES = {
    "desk": ("de ban", "ban lam viec", "ban hoc", "mini"),
    "indoor": ("trong nha", "noi that", "phong khach", "phong ngu"),
    "outdoor": ("ngoai troi", "san vuon", "ban cong"),
}
MONEY = re.compile(
    r"(?<![\w.,])([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{1,9}(?:[.,][0-9]{1,2})?)"
    r"\s*(nghin|ngan|trieu|vnd|dong|tr|k|d)\b"
)
GROUPED_NUMBER = re.compile(r"[0-9]{1,3}(?:[.,][0-9]{3})+")


def mentions(text, *phrases):
    """Whole-phrase match on normalized text."""
    return any(f" {phrase} " in f" {text} " for phrase in phrases)


def requested_color(message):
    text = unicodedata.normalize("NFC", message.casefold())
    match = COLOR_PATTERN.search(text)
    # "cây hồng môn" is a plant name, not a pink plant.
    if match and match.group(1) == "hồng" and match.group(0) in {"cây hồng", "cay hồng"} and re.match(r"\s+môn\b", text[match.end():]):
        return None
    return COLOR_TERMS[match.group(1)] if match else None


def match_budget(message, text):
    match = MONEY.search(text)
    if match is None:
        return None
    amount, unit = match.groups()
    if GROUPED_NUMBER.fullmatch(amount):
        amount = amount.replace(",", "").replace(".", "")
    multiplier = {"k": 1000, "nghin": 1000, "ngan": 1000, "tr": 1_000_000, "trieu": 1_000_000}
    budget = int(Decimal(amount.replace(",", ".")) * multiplier.get(unit, 1))
    return budget if 0 < budget <= MAX_BUDGET else None


def extract_criteria(message, text, money_text):
    """Turn "cây để bàn ít sáng dưới 300k" into {"placement": "desk", "light": "LOW_LIGHT", "budget": 300000, ...}."""
    detected = {}
    for field, choices in (("light", LIGHT_PHRASES), ("care", CARE_PHRASES), ("placement", PLACEMENT_PHRASES)):
        for value, phrases in choices.items():
            if mentions(text, *phrases):
                detected[field] = value
                break

    budget = match_budget(message, money_text)
    if budget is not None:
        detected["budget"] = budget
        detected["budget_exclusive"] = mentions(text, "duoi", "thap hon", "nho hon")
    if color := requested_color(message):
        detected["color"] = color
    if mentions(text, "thue", "cho thue"):
        detected["mode"] = "rent"
    elif mentions(text, "mua", "gia ban"):
        detected["mode"] = "buy"
    if mentions(text, "re nhat", "gia thap nhat", "gia tang dan"):
        detected["sort"] = "price"
    elif mentions(text, "de cham nhat"):
        detected["sort"] = "easy"
    return detected


def fallback_answer(message, context):
    text = normalize(message)
    detected = extract_criteria(message, text, normalize(message, keep_money=True))
    criteria = {**context, **detected}
    candidates = []
    if named := find_named_plant(text):
        candidates = find_candidates({"mode": criteria.get("mode", "buy")}, named)
    # Only search when this message is about products; small talk gets no cards.
    elif detected or mentions(text, "cay"):
        criteria.pop("product_id", None)
        candidates = find_candidates(criteria, plants_only=True)
    else:
        criteria = context
    mode = criteria.get("mode", "buy")
    return {
        "reply": UNAVAILABLE_WITH_PRODUCTS if candidates else UNAVAILABLE_REPLY,
        "products": [product_card(candidate, mode) for candidate in candidates[:RESULT_LIMIT]],
        "context": criteria,
        "sources": [],
    }
