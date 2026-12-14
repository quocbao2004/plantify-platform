import re

from django.utils import timezone

# 3 số đầu: mã tỉnh 001-096, hoặc mã quốc gia (không bắt đầu bằng 0) nếu khai sinh ở nước ngoài.
_CITIZEN_ID = re.compile(r"(?:0(?:0[1-9]|[1-8][0-9]|9[0-6])|[1-9][0-9]{2})([0-9])([0-9]{2})[0-9]{6}")


def is_valid_citizen_id(value: str) -> bool:
    """Check the structure of a 12-digit citizen ID; it cannot tell whether the ID exists."""
    match = _CITIZEN_ID.fullmatch(value)
    if not match:
        return False
    # Số thứ 4 gộp thế kỷ và giới tính: 0-1 là 19xx, 2-3 là 20xx, ...
    century, year = int(match[1]) // 2, int(match[2])
    return 1900 + century * 100 + year <= timezone.localdate().year
