from decimal import Decimal
import html
import re
from django.utils import timezone

from apps.rentals.constants.contracts import (
    CONTRACT_CODE_SUFFIX,
    DEFAULT_CONTRACT_FOOTER_TEXT,
    DEFAULT_CONTRACT_HEADER_TEXT,
    DEFAULT_CONTRACT_TEMPLATE_DESCRIPTION,
    DEFAULT_CONTRACT_TEMPLATE_HTML,
    DEFAULT_CONTRACT_TEMPLATE_NAME,
    DEFAULT_LESSOR_INFO,
    RENTAL_DEPOSIT_PERCENT,
    RENTAL_DEPOSIT_RATE,
)
from apps.rentals.models import ContractTemplate, RentalOrder

PLACEHOLDER_PATTERN = re.compile(r"\{\{\s*([a-zA-Z0-9_]+)\s*\}\}")


def format_vnd(amount: Decimal | int | float | None) -> str:
    value = int(round(float(amount or 0)))
    return f"{value:,}".replace(",", ".") + " VNĐ"


def calculate_rental_deposit_amount(rental_order: RentalOrder) -> Decimal:
    """Calculate deposit amount as 20% of total retail value (sale_price * quantity)."""
    total_retail_value = Decimal("0.00")
    for detail in rental_order.details.select_related("plant_detail"):
        if detail.plant_detail and detail.plant_detail.sale_price:
            total_retail_value += detail.plant_detail.sale_price * detail.quantity
    return (total_retail_value * RENTAL_DEPOSIT_RATE).quantize(Decimal("0.01"))


def ensure_default_contract_template() -> ContractTemplate:
    """Return the default ContractTemplate, seeding K&B Plants template if none exists."""
    default_tpl = ContractTemplate.objects.filter(is_default=True).first()
    if default_tpl:
        return default_tpl

    any_tpl = ContractTemplate.objects.first()
    if any_tpl:
        any_tpl.is_default = True
        any_tpl.save(update_fields=["is_default", "updated_at"])
        return any_tpl

    return ContractTemplate.objects.create(
        name=DEFAULT_CONTRACT_TEMPLATE_NAME,
        description=DEFAULT_CONTRACT_TEMPLATE_DESCRIPTION,
        content_html=DEFAULT_CONTRACT_TEMPLATE_HTML,
        header_text=DEFAULT_CONTRACT_HEADER_TEXT,
        footer_text=DEFAULT_CONTRACT_FOOTER_TEXT,
        repeat_header_footer=True,
        is_default=True,
    )


def _build_plant_items_table(rental_order: RentalOrder | None, custom_items: list | None = None) -> str:
    rows_html = []
    total_monthly = Decimal("0.00")

    if rental_order is not None:
        details = list(rental_order.details.select_related("plant_detail__plant"))
        for idx, item in enumerate(details, start=1):
            plant_name = item.plant_detail.plant.name if item.plant_detail and item.plant_detail.plant else "Cây cảnh"
            size = item.plant_detail.size if item.plant_detail else ""
            sku = item.plant_detail.sku if item.plant_detail else f"KB-ASSET-{idx:03d}"
            line_total = item.rental_price * item.quantity
            total_monthly += line_total
            rows_html.append(
                f"<tr>"
                f"<td style='border:1px solid #d1d5db;padding:6px;text-align:center;'>{idx}</td>"
                f"<td style='border:1px solid #d1d5db;padding:6px;'>{html.escape(str(sku))}</td>"
                f"<td style='border:1px solid #d1d5db;padding:6px;'>{html.escape(plant_name)}</td>"
                f"<td style='border:1px solid #d1d5db;padding:6px;text-align:center;'>{html.escape(str(size))}</td>"
                f"<td style='border:1px solid #d1d5db;padding:6px;text-align:center;'>{item.quantity}</td>"
                f"<td style='border:1px solid #d1d5db;padding:6px;text-align:right;'>{format_vnd(item.rental_price)}</td>"
                f"<td style='border:1px solid #d1d5db;padding:6px;text-align:right;'>{format_vnd(line_total)}</td>"
                f"</tr>"
            )
    elif custom_items:
        for idx, item in enumerate(custom_items, start=1):
            qty = int(item.get("quantity") or 1)
            unit_price = Decimal(str(item.get("unit_price") or 0))
            line_total = unit_price * qty
            total_monthly += line_total
            rows_html.append(
                f"<tr>"
                f"<td style='border:1px solid #d1d5db;padding:6px;text-align:center;'>{idx}</td>"
                f"<td style='border:1px solid #d1d5db;padding:6px;'>{html.escape(str(item.get('asset_code') or f'KB-ASSET-{idx:03d}'))}</td>"
                f"<td style='border:1px solid #d1d5db;padding:6px;'>{html.escape(str(item.get('plant_name') or ''))}</td>"
                f"<td style='border:1px solid #d1d5db;padding:6px;text-align:center;'>{html.escape(str(item.get('size') or ''))}</td>"
                f"<td style='border:1px solid #d1d5db;padding:6px;text-align:center;'>{qty}</td>"
                f"<td style='border:1px solid #d1d5db;padding:6px;text-align:right;'>{format_vnd(unit_price)}</td>"
                f"<td style='border:1px solid #d1d5db;padding:6px;text-align:right;'>{format_vnd(line_total)}</td>"
                f"</tr>"
            )

    if not rows_html:
        rows_html.append(
            "<tr><td colspan='7' style='border:1px solid #d1d5db;padding:8px;text-align:center;color:#6b7280;'>"
            "Chưa có danh mục cây thuê"
            "</td></tr>"
        )

    return (
        "<table style='width:100%;border-collapse:collapse;margin:10px 0;font-size:13px;'>"
        "<thead><tr style='background:#f3f4f6;'>"
        "<th style='border:1px solid #d1d5db;padding:6px;'>STT</th>"
        "<th style='border:1px solid #d1d5db;padding:6px;'>Mã tài sản (QR)</th>"
        "<th style='border:1px solid #d1d5db;padding:6px;'>Tên cây cảnh</th>"
        "<th style='border:1px solid #d1d5db;padding:6px;'>Quy cách</th>"
        "<th style='border:1px solid #d1d5db;padding:6px;'>SL</th>"
        "<th style='border:1px solid #d1d5db;padding:6px;'>Đơn giá/tháng</th>"
        "<th style='border:1px solid #d1d5db;padding:6px;'>Thành tiền/tháng</th>"
        "</tr></thead>"
        f"<tbody>{''.join(rows_html)}"
        f"<tr><td colspan='6' style='border:1px solid #d1d5db;padding:6px;text-align:right;font-weight:bold;'>"
        "TỔNG CỘNG (Chưa gồm VAT)</td>"
        f"<td style='border:1px solid #d1d5db;padding:6px;text-align:right;font-weight:bold;'>{format_vnd(total_monthly)}</td>"
        "</tr></tbody></table>"
    )


def build_contract_context(
    *,
    rental_order: RentalOrder | None = None,
    contract_data: dict | None = None,
    contract_code: str = "",
    start_date=None,
    end_date=None,
    total_value=None,
    deposit_amount=None,
) -> dict[str, str]:
    now = timezone.localdate()
    data = dict(contract_data or {})

    resolved_start = start_date or (rental_order.start_date if rental_order else now)
    resolved_end = end_date or (rental_order.end_date if rental_order else now)
    resolved_total = (
        total_value
        if total_value is not None
        else (rental_order.total_rental_amount if rental_order else Decimal("0.00"))
    )

    if deposit_amount is not None:
        resolved_deposit = deposit_amount
    elif rental_order is not None:
        resolved_deposit = (
            rental_order.deposit_amount
            if rental_order.deposit_amount
            else calculate_rental_deposit_amount(rental_order)
        )
    else:
        resolved_deposit = Decimal("0.00")

    days = max(1, (resolved_end - resolved_start).days) if resolved_start and resolved_end else 30
    rental_months = data.get("rental_months") or str(max(1, round(days / 30)))

    lessee_name = data.get("lessee_name") or (rental_order.recipient_name if rental_order else "")
    lessee_phone = data.get("lessee_phone") or (rental_order.recipient_phone if rental_order else "")
    lessee_email = data.get("lessee_email") or (
        rental_order.user.email if rental_order and rental_order.user else ""
    )
    delivery_address = data.get("delivery_address") or (
        rental_order.delivery_address if rental_order else ""
    )

    raw_context = {
        **DEFAULT_LESSOR_INFO,
        "contract_code": contract_code or f"001/{CONTRACT_CODE_SUFFIX}",
        "sign_day": f"{now.day:02d}",
        "sign_month": f"{now.month:02d}",
        "sign_year": str(now.year),
        "contract_location": str(data.get("contract_location") or "TP. Hồ Chí Minh"),
        "lessee_name": str(lessee_name or "..........................."),
        "lessee_address": str(data.get("lessee_address") or delivery_address or "..........................."),
        "lessee_id_or_tax": str(data.get("lessee_id_or_tax") or "..........................."),
        "lessee_representative": str(data.get("lessee_representative") or lessee_name or "..........................."),
        "lessee_position": str(data.get("lessee_position") or "Khách hàng"),
        "lessee_phone": str(lessee_phone or "..........................."),
        "lessee_email": str(lessee_email or "..........................."),
        "delivery_address": str(delivery_address or "..........................."),
        "rental_months": str(rental_months),
        "start_date": resolved_start.strftime("%d/%m/%Y") if hasattr(resolved_start, "strftime") else str(resolved_start),
        "end_date": resolved_end.strftime("%d/%m/%Y") if hasattr(resolved_end, "strftime") else str(resolved_end),
        "delivery_date": str(data.get("delivery_date") or (resolved_start.strftime("%d/%m/%Y") if hasattr(resolved_start, "strftime") else "")),
        "shipping_fee": format_vnd(data.get("shipping_fee") or 0),
        "monthly_rental_amount": format_vnd(resolved_total),
        "monthly_rental_amount_words": str(data.get("monthly_rental_amount_words") or "Theo tổng giá trị hợp đồng"),
        "deposit_amount": format_vnd(resolved_deposit),
        "deposit_percent": str(data.get("deposit_percent") or RENTAL_DEPOSIT_PERCENT),
        "payment_cycle_months": str(data.get("payment_cycle_months") or "1"),
        "care_frequency_per_week": str(data.get("care_frequency_per_week") or "2"),
        "care_weekdays": str(data.get("care_weekdays") or "Thứ 2 và Thứ 5"),
    }

    escaped_context = {key: html.escape(val) for key, val in raw_context.items()}
    escaped_context["plant_items_table"] = _build_plant_items_table(
        rental_order,
        custom_items=data.get("custom_items"),
    )
    return escaped_context


def render_contract_html(template_html: str, context: dict[str, str]) -> str:
    """Replace {{placeholder}} tokens in template_html with values from context."""
    def _replace(match):
        key = match.group(1)
        return context.get(key, match.group(0))

    return PLACEHOLDER_PATTERN.sub(_replace, template_html or "")
