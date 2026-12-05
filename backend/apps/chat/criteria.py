import re
import unicodedata
from decimal import Decimal

from apps.catalog.constants.choices import CareLevel, LightRequirement

MODES = ("buy", "rent")
PLACEMENT_CHOICES = ("desk", "indoor", "outdoor")
SORT_CHOICES = ("price", "easy")
MAX_BUDGET = 100_000_000

COLORS = {
    "red": ("đỏ", "do"),
    "pink": ("hồng", "hong"),
    "purple": ("tím", "tim"),
    "yellow": ("vàng", "vang"),
    "white": ("trắng", "trang"),
    "orange": ("cam",),
    "green": ("xanh lá", "xanh la", "xanh"),
    "blue": ("xanh dương", "xanh duong", "xanh lam", "xanh biển", "xanh bien"),
}
COLOR_NAMES = {color: words[0] for color, words in COLORS.items()}
COLOR_TERMS = {word: color for color, words in COLORS.items() for word in words}
COLOR_WORD = "|".join(sorted(map(re.escape, COLOR_TERMS), key=len, reverse=True))
COLOR_PART = r"(?:lá|la|hoa|bông|bong|viền|vien|gân|gan)"
COLOR_PATTERN = re.compile(rf"\b(?:(?:{COLOR_PART}|cây|cay)\s+(?:(?:có|co)\s+)?(?:(?:màu|mau)\s+)?|(?:màu|mau)\s+)({COLOR_WORD})\b")
COLOR_INTRO = re.compile(r"\b(?:màu|mau)\s+")
COLOR_SUFFIX = re.compile(rf"\b({COLOR_WORD})(?:\s+(?:tía|tia|thẫm|tham|đậm|dam|nhạt|nhat|đô|do))?$")


def requested_color(message):
    text = unicodedata.normalize("NFC", message.casefold())
    match = COLOR_PATTERN.search(text)
    if match and match.group(1) == "hồng" and match.group(0) in {"cây hồng", "cay hồng"} and re.match(r"\s+môn\b", text[match.end():]):
        return None
    return COLOR_TERMS[match.group(1)] if match else None


def matches_catalog_color(name, description, color):
    name = unicodedata.normalize("NFC", name.casefold()).strip()
    suffix = COLOR_SUFFIX.search(name)
    if suffix and COLOR_TERMS[suffix.group(1)] == color:
        return True
    text = unicodedata.normalize("NFC", description.casefold())
    plant_color = re.compile(
        rf"\b(?:{COLOR_PART}|cây|cay)\s+(?:(?:có|co|sắc|sac|ánh|anh)\s+)?"
        rf"(?:(?:màu|mau)\s+)?({COLOR_WORD})\b"
    )
    return any(COLOR_TERMS[match.group(1)] == color for match in plant_color.finditer(text))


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


def normalize(value, keep_money=False):
    value = unicodedata.normalize("NFKD", value.casefold().replace("đ", "d"))
    value = "".join(character for character in value if not unicodedata.combining(character))
    pattern = r"[^a-z0-9.,]+" if keep_money else r"[^a-z0-9]+"
    return " ".join(re.sub(pattern, " ", value).split())


def mentions(text, *phrases):
    return any(f" {phrase} " in f" {text} " for phrase in phrases)


def match_budget(message):
    match = MONEY.search(normalize(message, keep_money=True))
    if match is None:
        return None
    amount, unit = match.groups()
    if GROUPED_NUMBER.fullmatch(amount):
        amount = amount.replace(",", "").replace(".", "")
    multiplier = {"k": 1000, "nghin": 1000, "ngan": 1000, "tr": 1_000_000, "trieu": 1_000_000}
    budget = int(Decimal(amount.replace(",", ".")) * multiplier.get(unit, 1))
    return budget if 0 < budget <= MAX_BUDGET else None


def extract_criteria(message, text):
    detected = {}
    for field, choices in (("light", LIGHT_PHRASES), ("care", CARE_PHRASES), ("placement", PLACEMENT_PHRASES)):
        for value, phrases in choices.items():
            if mentions(text, *phrases):
                detected[field] = value
                break

    budget = match_budget(message)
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
