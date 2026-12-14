"""Định dạng số tiền, ngày tháng theo cách viết trong văn bản tiếng Việt."""
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

_DIGITS = ("không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín")
_SCALES = ("", "nghìn", "triệu")
_BILLION = 1_000_000_000


def _read_group(number: int, *, full: bool) -> str:
    """Read 0-999. `full` keeps the leading zeros ("không trăm linh năm")."""
    hundreds, rest = divmod(number, 100)
    tens, units = divmod(rest, 10)
    words = []
    if full or hundreds:
        words += [_DIGITS[hundreds], "trăm"]
    if tens == 0:
        if units:
            if words:
                words.append("linh")
            words.append(_DIGITS[units])
        return " ".join(words)
    words += ["mười"] if tens == 1 else [_DIGITS[tens], "mươi"]
    if units == 1 and tens > 1:
        words.append("mốt")
    elif units == 5:
        words.append("lăm")
    elif units:
        words.append(_DIGITS[units])
    return " ".join(words)


def number_to_words(number: int) -> str:
    if number < 0:
        return f"âm {number_to_words(-number)}"
    if number == 0:
        return _DIGITS[0]
    billions, rest = divmod(number, _BILLION)
    words = [f"{number_to_words(billions)} tỷ"] if billions else []
    for power in (2, 1, 0):
        group = rest // 1000**power % 1000
        if group:
            words.append(f"{_read_group(group, full=bool(words))} {_SCALES[power]}".strip())
    return " ".join(words)


def _to_dong(amount: Decimal) -> int:
    return int(Decimal(amount).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def format_money(amount: Decimal) -> str:
    return f"{_to_dong(amount):,}".replace(",", ".") + " đồng"


def format_money_words(amount: Decimal) -> str:
    words = number_to_words(_to_dong(amount))
    return f"{words[0].upper()}{words[1:]} đồng"


def format_date(value: date) -> str:
    return value.strftime("%d/%m/%Y")


def format_date_long(value: date) -> str:
    return f"ngày {value.day:02d} tháng {value.month:02d} năm {value.year}"
