from decimal import Decimal
import unicodedata

from django.conf import settings

SHIPPING_CITY_LABEL = "TP. Hồ Chí Minh"

SHIPPING_FEE_INNER_VND = Decimal("20000.00")
SHIPPING_FEE_OUTER_VND = Decimal("30000.00")
SHIPPING_FEE_SUBURBAN_VND = Decimal("40000.00")

HCMC_INNER_DISTRICTS = (
    "Quận 1",
    "Quận 3",
    "Quận 4",
    "Quận 5",
    "Quận 6",
    "Quận 8",
    "Quận 10",
    "Quận 11",
    "Quận Bình Thạnh",
    "Quận Phú Nhuận",
    "Quận Gò Vấp",
    "Quận Tân Bình",
    "Quận Tân Phú",
)

HCMC_OUTER_DISTRICTS = (
    "Quận 7",
    "Quận 12",
    "Quận Bình Tân",
    "TP. Thủ Đức",
)

HCMC_SUBURBAN_DISTRICTS = (
    "Huyện Bình Chánh",
    "Huyện Hóc Môn",
    "Huyện Củ Chi",
    "Huyện Nhà Bè",
    "Huyện Cần Giờ",
)

INVALID_HCMC_DISTRICT_ERROR = (
    "Chỉ hỗ trợ giao hàng trong khu vực TP. Hồ Chí Minh. "
    "Vui lòng chọn Phường/Xã hợp lệ từ danh sách gợi ý."
)


def _normalize_text(value: str) -> str:
    text = unicodedata.normalize("NFD", value.strip().lower())
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return text.replace("đ", "d")


HCMC_DISTRICT_SHIPPING_FEES: dict[str, Decimal] = {
    **{_normalize_text(name): SHIPPING_FEE_INNER_VND for name in HCMC_INNER_DISTRICTS},
    **{_normalize_text(name): SHIPPING_FEE_OUTER_VND for name in HCMC_OUTER_DISTRICTS},
    **{_normalize_text(name): SHIPPING_FEE_SUBURBAN_VND for name in HCMC_SUBURBAN_DISTRICTS},
}


def is_valid_hcmc_district(district: str) -> bool:
    normalized = _normalize_text(district or "")
    return normalized in HCMC_DISTRICT_SHIPPING_FEES


HCMC_ALL_DISTRICTS_SORTED = sorted(
    (*HCMC_INNER_DISTRICTS, *HCMC_OUTER_DISTRICTS, *HCMC_SUBURBAN_DISTRICTS),
    key=len,
    reverse=True,
)


def extract_hcmc_district_from_address(address: str | None = None) -> str:
    """Extract canonical HCMC district name from a full delivery address string."""
    normalized_addr = _normalize_text(address or "")
    if not normalized_addr:
        return ""
    for district in HCMC_ALL_DISTRICTS_SORTED:
        if _normalize_text(district) in normalized_addr:
            return district
    return ""


def resolve_hcmc_shipping_fee(district: str | None = None) -> Decimal:
    """
    Resolve shipping fee by HCMC district constant table.
    Falls back to settings.CHECKOUT_SHIPPING_FEE_VND when district is omitted.
    """
    if district and district.strip():
        normalized = _normalize_text(district)
        if normalized in HCMC_DISTRICT_SHIPPING_FEES:
            return HCMC_DISTRICT_SHIPPING_FEES[normalized]
    return Decimal(settings.CHECKOUT_SHIPPING_FEE_VND).quantize(Decimal("0.01"))


# Nhận đơn và bắt đầu giao.
SHIPMENT_NOT_YOURS_ERROR = "Chỉ nhân viên được phân công mới nhận được vận đơn này."
SHIPMENT_NOT_ACCEPTABLE_ERROR = "Vận đơn không còn ở trạng thái chờ nhận."
SHIPMENT_NOT_ACCEPTED_ERROR = "Nhân viên phải bấm Nhận đơn trước khi bắt đầu giao."
SHIPMENT_TOO_EARLY_ERROR = "Chưa đến ngày giao: vận đơn hẹn ngày {date}."
