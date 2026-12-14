"""Customer rental requests: pricing, sending and cancelling them."""
import calendar
import secrets
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone

from apps.catalog.constants.choices import PlantServiceType
from apps.catalog.models import PlantAsset, PlantsDetail
from apps.rentals.constants.contracts import TemplateKind
from apps.rentals.constants.orders import (
    CANCEL_NOT_ALLOWED_ERROR,
    DELIVERY_FEE,
    DEPOSIT_SALE_PRICE_RATE,
    FREE_DELIVERY_MONTHLY_AMOUNT,
    MAX_ORDER_AMOUNT,
    NO_DEFAULT_TEMPLATE_ERROR,
    ORDER_AMOUNT_ERROR,
    ORDER_CODE_ERROR,
    ORDER_CODE_MAX_ATTEMPTS,
    ORDER_CODE_PREFIX,
    PLANT_NOT_ENOUGH_ERROR,
    PLANT_NOT_RENTABLE_ERROR,
    PLANT_OUT_OF_STOCK_ERROR,
    PRICE_CHANGED_ERROR,
    RENTAL_DISCOUNTS,
    PaymentPlan,
)
from apps.rentals.models import ContractTemplate, RentalContract, RentalOrder, RentalOrderDetail
from apps.rentals.services.contract_documents import ContractData, render_contract_document
from apps.rentals.services.contracts import CONTRACTABLE_ORDER_STATUSES
from config.exceptions import BusinessRuleError, ConflictError

RENTABLE_HEALTH = (PlantAsset.HealthCondition.EXCELLENT, PlantAsset.HealthCondition.FAIR)


@dataclass
class RentalLine:
    variant: PlantsDetail
    quantity: int
    available: int
    monthly: Decimal
    total: Decimal
    deposit: Decimal


@dataclass
class RentalQuote:
    lines: list[RentalLine]
    months: int
    payment_plan: str
    discount_rate: Decimal
    monthly: Decimal
    total: Decimal
    deposit: Decimal
    delivery_fee: Decimal

    @property
    def first_period(self) -> Decimal:
        return first_period_amount(self.total, self.months, self.payment_plan)

    @property
    def first_payment(self) -> Decimal:
        return self.first_period + self.deposit + self.delivery_fee


def _to_dong(amount: Decimal) -> Decimal:
    return amount.quantize(Decimal("1"), rounding=ROUND_HALF_UP)


def first_period_amount(total: Decimal, months: int, payment_plan: str) -> Decimal:
    return total if payment_plan == PaymentPlan.PREPAID else _to_dong(total / months)


def discount_rate_for(months: int, payment_plan: str) -> Decimal:
    reached = max(tier for tier in RENTAL_DISCOUNTS if tier <= months)
    return RENTAL_DISCOUNTS[reached][payment_plan]


def delivery_fee_for(monthly: Decimal) -> Decimal:
    return Decimal("0") if monthly >= FREE_DELIVERY_MONTHLY_AMOUNT else DELIVERY_FEE


def rental_end_date(start: date, months: int) -> date:
    """Last day of the term: a one-month rental from 01/01 ends on 31/01."""
    month_index = start.month - 1 + months
    year, month = start.year + month_index // 12, month_index % 12 + 1
    day = min(start.day, calendar.monthrange(year, month)[1])
    return date(year, month, day) - timedelta(days=1)


def _available_quantity(variant: PlantsDetail) -> int:
    # BR-14: khi SKU đã gắn mã từng cây thì đếm cây khỏe đang rảnh, chưa gắn thì theo tồn kho.
    return variant.healthy_assets if variant.total_assets else variant.stock_quantity


def _load_variants(items: list[dict]) -> dict:
    variants = (
        PlantsDetail.objects.select_related("plant__category")
        .annotate(
            total_assets=Count("assets"),
            healthy_assets=Count(
                "assets",
                filter=Q(
                    assets__status=PlantAsset.AssetStatus.AVAILABLE,
                    assets__health_condition__in=RENTABLE_HEALTH,
                ),
            ),
        )
        .filter(pk__in=[item["plant_detail"] for item in items])
    )
    return {variant.pk: variant for variant in variants}


def _is_rentable(variant: PlantsDetail | None) -> bool:
    return bool(
        variant
        and variant.plant.is_active
        and variant.plant.category.is_active
        and variant.plant.service_type != PlantServiceType.BUY_ONLY
        and variant.status == PlantsDetail.PlantStatus.AVAILABLE
        and variant.rental_price > 0
    )


def quote_rental(items: list[dict], months: int, payment_plan: str) -> RentalQuote:
    """Price a request from the catalogue; amounts sent by a client are never used."""
    variants = _load_variants(items)
    rate = discount_rate_for(months, payment_plan)
    lines = []
    for item in items:
        variant, quantity = variants.get(item["plant_detail"]), item["quantity"]
        if not _is_rentable(variant):
            raise ConflictError(PLANT_NOT_RENTABLE_ERROR)
        available = _available_quantity(variant)
        name = f"{variant.plant.name} ({variant.size})" if variant.size else variant.plant.name
        if available < 1:
            raise ConflictError(PLANT_OUT_OF_STOCK_ERROR.format(name=name))
        if quantity > available:
            raise ConflictError(PLANT_NOT_ENOUGH_ERROR.format(name=name, available=available))

        monthly = variant.rental_price * quantity
        # Làm tròn theo tháng để tổng tiền luôn bằng số tháng nhân tiền mỗi tháng.
        discounted_month = _to_dong(monthly * (1 - rate))
        deposit = _to_dong(max(variant.rental_price, variant.sale_price * DEPOSIT_SALE_PRICE_RATE))
        lines.append(
            RentalLine(
                variant=variant,
                quantity=quantity,
                available=available,
                monthly=monthly,
                total=discounted_month * months,
                deposit=deposit * quantity,
            )
        )

    monthly = sum(line.monthly for line in lines)
    total = sum(line.total for line in lines)
    deposit = sum(line.deposit for line in lines)
    if total + deposit >= MAX_ORDER_AMOUNT:
        raise BusinessRuleError(ORDER_AMOUNT_ERROR)
    return RentalQuote(
        lines=lines,
        months=months,
        payment_plan=payment_plan,
        discount_rate=rate,
        monthly=monthly,
        total=total,
        deposit=deposit,
        delivery_fee=delivery_fee_for(monthly),
    )


def _build_request(data: dict[str, Any]) -> tuple[RentalQuote, RentalOrder, list[RentalOrderDetail]]:
    quote = quote_rental(data["items"], data["months"], data["payment_plan"])
    start, end = data["start_date"], rental_end_date(data["start_date"], data["months"])
    order = RentalOrder(
        start_date=start,
        end_date=end,
        total_rental_amount=quote.total,
        deposit_amount=quote.deposit,
        payment_plan=data["payment_plan"],
        delivery_address=data["delivery_address"],
        recipient_name=data["recipient_name"],
        recipient_phone=data["recipient_phone"],
        notes=data["notes"],
        lessee_info=data["lessee_info"],
    )
    details = [
        RentalOrderDetail(
            plant_detail=line.variant,
            quantity=line.quantity,
            rental_price=line.variant.rental_price,
            rental_duration_days=(end - start).days + 1,
            total_price=line.total,
        )
        for line in quote.lines
    ]
    return quote, order, details


def _default_template() -> ContractTemplate:
    template = (
        ContractTemplate.objects.select_related("header", "footer")
        .filter(kind=TemplateKind.CONTRACT, is_default=True)
        .first()
    )
    if template is None:
        raise ConflictError(NO_DEFAULT_TEMPLATE_ERROR)
    return template


def preview_request_contract(data: dict[str, Any]) -> dict[str, Any]:
    """What the contract will look like once the request is approved; nothing is saved."""
    template = _default_template()
    quote, order, details = _build_request(data)
    document = render_contract_document(
        ContractData(
            order=order,
            details=details,
            start_date=order.start_date,
            end_date=order.end_date,
            total_value=quote.total,
            deposit_amount=quote.deposit,
            lessee_info=order.lessee_info,
        ),
        template.content,
        header=template.header,
        footer=template.footer,
        repeat_header=template.repeat_header,
        repeat_footer=template.repeat_footer,
    )
    return {
        **document,
        "total_rental_amount": str(quote.total),
        "deposit_amount": str(quote.deposit),
    }


def _generate_order_code() -> str:
    prefix = f"{ORDER_CODE_PREFIX}-{timezone.localdate():%Y%m%d}"
    for _ in range(ORDER_CODE_MAX_ATTEMPTS):
        code = f"{prefix}-{secrets.token_hex(3).upper()}"
        if not RentalOrder.objects.filter(order_code=code).exists():
            return code
    raise ConflictError(ORDER_CODE_ERROR)


@transaction.atomic
def submit_request(user, data: dict[str, Any]) -> RentalOrder:
    """Save the request for review. The contract is drawn up when the store approves it."""
    quote, order, details = _build_request(data)
    previewed = (data["total_rental_amount"], data["deposit_amount"])
    if previewed != (quote.total, quote.deposit):
        raise ConflictError(PRICE_CHANGED_ERROR)

    order.user = user
    order.order_code = _generate_order_code()
    order.save()
    for detail in details:
        detail.rental_order = order
        detail.save()
    return order


@transaction.atomic
def cancel_rental_order(order: RentalOrder, reason: str = "") -> RentalOrder:
    """Cancel a request that has no signed contract and drop its draft."""
    # Khóa hợp đồng trước đơn, cùng thứ tự với lúc xác nhận ký.
    list(RentalContract.objects.select_for_update().filter(rental_order=order))
    order = RentalOrder.objects.select_for_update().get(pk=order.pk)
    contract = RentalContract.objects.filter(rental_order=order).first()
    if order.status not in CONTRACTABLE_ORDER_STATUSES or (
        contract and contract.status != RentalContract.ContractStatus.DRAFT
    ):
        raise ConflictError(CANCEL_NOT_ALLOWED_ERROR)

    if contract:
        contract.delete()
    order.status = RentalOrder.RentalStatus.CANCELLED
    order.cancel_reason = reason
    order.save(update_fields=["status", "cancel_reason", "updated_at"])
    return order
