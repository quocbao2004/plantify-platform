"""Mua lại cây đang thuê (BR-22): giá = giá bán − 50% tiền thuê đã trả cho cây, tối thiểu 30% giá bán.

Khách chọn cây, trả qua VNPay hoặc cấn trừ vào cọc. Cây thuộc về khách, ngừng chăm sóc và không thu hồi;
mua hết cây thì hợp đồng sang quyết toán (Bước 8) mà không cần vận đơn thu hồi.
"""
import logging
import secrets
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.catalog.constants.choices import PlantServiceType
from apps.catalog.models import PlantAsset
from apps.payments.models import Transaction
from apps.rentals.constants import buyouts as C
from apps.rentals.constants.orders import PaymentPlan
from apps.rentals.models import (
    PlantDamageReport,
    RentalBuyout,
    RentalContract,
    RentalExtension,
    RentalInvoice,
    RentalOrder,
    RentalOrderAsset,
    ShipPlants,
)
from apps.rentals.services.care_scheduler import cancel_future_maintenance_tasks
from apps.rentals.services.first_payment import first_payment_for
from apps.rentals.services.invoices import rent_owed
from apps.rentals.services.rental_requests import to_dong
from apps.notifications import messages as N
from apps.notifications.services import notify, notify_admins
from config.exceptions import BusinessRuleError, ConflictError

logger = logging.getLogger("plantify")

Status = RentalBuyout.Status
Choice = RentalBuyout.PaymentChoice
OPEN_DAMAGE = (PlantDamageReport.Status.PENDING_REVIEW, PlantDamageReport.Status.REPLACING)


def kept_links(order: RentalOrder):
    """Cây còn thuê (chưa mua lại): chăm sóc, thu hồi và tính tiền thuê chỉ trên các cây này."""
    return order.assets.filter(bought_out_at__isnull=True)


def all_bought_out(contract: RentalContract) -> bool:
    links = contract.rental_order.assets
    return links.exists() and not links.filter(bought_out_at__isnull=True).exists()


def rent_paid(contract: RentalContract) -> Decimal:
    """Tiền thuê khách đã trả cho cả hợp đồng: kỳ đầu (hoặc trả trước), hóa đơn tháng và gia hạn đã trả."""
    order = contract.rental_order
    if order.payment_plan == PaymentPlan.MONTHLY and contract.invoices.exists():
        paid = first_payment_for(order).rent
        paid += contract.invoices.filter(status=RentalInvoice.Status.PAID).aggregate(t=Sum("amount"))["t"] or 0
    else:
        paid = contract.total_value
    paid += contract.extensions.filter(status=RentalExtension.Status.PAID).aggregate(t=Sum("amount"))["t"] or 0
    return Decimal(paid)


def _monthly_total(order: RentalOrder) -> Decimal:
    return sum((line.rental_price * line.quantity for line in order.details.all()), Decimal("0"))


def can_buy(link: RentalOrderAsset) -> bool:
    """Cây đặt "Chỉ cho thuê" thì không bán, kể cả cho khách đang thuê."""
    return link.detail.plant_detail.plant.service_type != PlantServiceType.RENT_ONLY


def price_for(link: RentalOrderAsset, paid: Decimal, monthly_total: Decimal) -> dict:
    """Giá mua một cây; tiền thuê đã trả chia theo giá thuê tháng của từng cây."""
    variant = link.detail.plant_detail
    sale = variant.sale_price or Decimal("0")
    plant_rent = to_dong(paid * link.detail.rental_price / monthly_total) if monthly_total else Decimal("0")
    price = max(sale - to_dong(plant_rent * C.RENT_CREDIT_RATE), to_dong(sale * C.MIN_PRICE_RATE))
    return {
        "asset": str(link.asset_id),
        "asset_code": link.asset.asset_code,
        "plant_name": variant.plant.name,
        "size": variant.size,
        "sale_price": str(sale),
        "rent_paid": str(plant_rent),
        "price": str(price),
    }


def deposit_buyouts(contract: RentalContract) -> Decimal:
    """Tiền mua lại cây khách chọn cấn trừ vào cọc."""
    done = contract.buyouts.filter(status=Status.COMPLETED, payment_choice=Choice.DEPOSIT)
    return done.aggregate(t=Sum("amount"))["t"] or Decimal("0")


def deposit_available(contract: RentalContract) -> Decimal:
    left = contract.rental_order.deposit_amount - rent_owed(contract) - deposit_buyouts(contract)
    return max(left, Decimal("0"))


def buyout_quote(contract: RentalContract) -> dict:
    order = contract.rental_order
    paid, monthly = rent_paid(contract), _monthly_total(order)
    links = order.assets.select_related("asset", "detail__plant_detail__plant")
    plants = []
    for link in links:
        row = price_for(link, paid, monthly)
        row["bought_out"] = link.bought_out_at is not None
        row["can_buy"] = not row["bought_out"] and can_buy(link)
        plants.append(row)
    return {"plants": plants, "deposit_available": str(deposit_available(contract)), "rent_paid": str(paid)}


def _code() -> str:
    return f"ML{timezone.localdate():%Y%m%d}{secrets.token_hex(3).upper()}"


@transaction.atomic
def request_buyout(contract: RentalContract, *, user, asset_ids: list, payment_choice: str) -> RentalBuyout:
    order = RentalOrder.objects.select_for_update().get(pk=contract.rental_order_id)
    contract = RentalContract.objects.select_for_update().get(pk=contract.pk)
    if contract.status != RentalContract.ContractStatus.ACTIVE or hasattr(contract, "settlement"):
        raise ConflictError(C.NOT_ACTIVE_ERROR)
    if contract.terminated_for_debt_at:
        raise ConflictError(C.TERMINATED_ERROR)
    wanted = {str(asset_id) for asset_id in asset_ids}
    if not wanted:
        raise BusinessRuleError(C.NO_PLANTS_ERROR)

    links = {
        str(link.asset_id): link
        for link in kept_links(order).select_related("asset", "detail__plant_detail__plant")
    }
    for asset_id in wanted:
        if asset_id not in links:
            code = PlantAsset.objects.filter(pk=asset_id).values_list("asset_code", flat=True).first() or asset_id
            raise BusinessRuleError(C.PLANT_NOT_AVAILABLE_ERROR.format(code=code))
        if not can_buy(links[asset_id]):
            raise BusinessRuleError(C.PLANT_RENT_ONLY_ERROR.format(code=links[asset_id].asset.asset_code))
    under_review = contract.damage_reports.filter(asset_id__in=wanted, status__in=OPEN_DAMAGE).select_related("asset")
    if report := under_review.first():
        raise ConflictError(C.PLANT_UNDER_REVIEW_ERROR.format(code=report.asset.asset_code))

    # Một yêu cầu chờ thanh toán thay cho yêu cầu cũ.
    contract.buyouts.filter(status=Status.PENDING_PAYMENT).update(status=Status.CANCELLED, updated_at=timezone.now())
    paid, monthly = rent_paid(contract), _monthly_total(order)
    items = [price_for(links[asset_id], paid, monthly) for asset_id in sorted(wanted, key=lambda a: links[a].asset.asset_code)]
    amount = sum((Decimal(item["price"]) for item in items), Decimal("0"))
    if payment_choice == Choice.DEPOSIT and amount > deposit_available(contract):
        raise ConflictError(C.DEPOSIT_TOO_LOW_ERROR.format(available=deposit_available(contract), amount=amount))

    buyout = RentalBuyout.objects.create(
        contract=contract,
        buyout_code=_code(),
        items=items,
        amount=amount,
        payment_choice=payment_choice,
        requested_by=user,
    )
    if payment_choice == Choice.DEPOSIT:
        _complete(buyout, order, contract)
    return buyout


def payable_buyout(buyout: RentalBuyout) -> RentalBuyout:
    if buyout.status != Status.PENDING_PAYMENT or buyout.payment_choice != Choice.VNPAY:
        raise ConflictError(C.NOT_PAYABLE_ERROR)
    if buyout.contract.status != RentalContract.ContractStatus.ACTIVE:
        raise ConflictError(C.NOT_ACTIVE_ERROR)
    # Yêu cầu tạo trước khi cây chuyển sang chỉ cho thuê thì không mở thanh toán nữa.
    links = buyout.contract.rental_order.assets.filter(asset_id__in=[item["asset"] for item in buyout.items])
    for link in links.select_related("asset", "detail__plant_detail__plant"):
        if not can_buy(link):
            raise ConflictError(C.PLANT_RENT_ONLY_ERROR.format(code=link.asset.asset_code))
    return buyout


def mark_buyout_paid(payment: Transaction) -> None:
    """Gọi khi VNPay xác nhận tiền (đơn thuê đã khóa)."""
    buyout = RentalBuyout.objects.select_for_update().get(pk=payment.rental_buyout_id)
    contract = RentalContract.objects.select_for_update().get(pk=buyout.contract_id)
    if buyout.status != Status.PENDING_PAYMENT or contract.status != RentalContract.ContractStatus.ACTIVE:
        # Tiền về khi yêu cầu đã hủy hoặc hợp đồng đã kết thúc: cần hoàn lại cho khách.
        logger.warning("Buyout %s was paid while %s", buyout.buyout_code, buyout.status)
        return
    _complete(buyout, contract.rental_order, contract)


def _complete(buyout: RentalBuyout, order: RentalOrder, contract: RentalContract) -> None:
    now = timezone.now()
    asset_ids = [item["asset"] for item in buyout.items]
    links = kept_links(order).filter(asset_id__in=asset_ids)
    if links.count() != len(asset_ids):
        logger.warning("Buyout %s covers plants no longer on the contract", buyout.buyout_code)
        buyout.status = Status.CANCELLED
        buyout.save(update_fields=["status", "updated_at"])
        return
    monthly_before = _monthly_total_kept(order)
    links.update(buyout=buyout, bought_out_at=now, updated_at=now)
    PlantAsset.objects.filter(pk__in=asset_ids).update(
        status=PlantAsset.AssetStatus.SOLD,
        current_location=C.SOLD_LOCATION.format(code=contract.contract_code)[:255],
        updated_at=now,
    )
    buyout.status = Status.COMPLETED
    buyout.completed_at = now
    buyout.save(update_fields=["status", "completed_at", "updated_at"])
    codes = ", ".join(item["asset_code"] for item in buyout.items)
    amount = f"{buyout.amount:,.0f}".replace(",", ".") + " đ"
    notify(order.user, kind="BUYOUT_DONE", title=N.BUYOUT_DONE(codes=codes, amount=amount), link="/orders?tab=RENTALS")
    notify_admins(
        kind="BUYOUT_DONE", title=N.BUYOUT_ADMIN(codes=codes, contract=contract.contract_code), link="/admin/closings"
    )

    if all_bought_out(contract):
        _close_for_full_buyout(order, contract, now)
        return
    # Cây đã mua thì thôi tính tiền thuê ở các hóa đơn chưa phát hành.
    monthly_after = _monthly_total_kept(order)
    if monthly_before:
        for invoice in contract.invoices.select_for_update().filter(status=RentalInvoice.Status.SCHEDULED):
            invoice.amount = to_dong(invoice.amount * monthly_after / monthly_before)
            invoice.save(update_fields=["amount", "updated_at"])


def _monthly_total_kept(order: RentalOrder) -> Decimal:
    return sum(
        (link.detail.rental_price for link in kept_links(order).select_related("detail")), Decimal("0")
    )


def _close_for_full_buyout(order: RentalOrder, contract: RentalContract, now) -> None:
    """Khách mua hết cây: không còn gì để chăm sóc hay thu hồi, hợp đồng sang quyết toán cọc."""
    today = timezone.localdate()
    cancel_future_maintenance_tasks(contract)
    contract.extensions.filter(
        status__in=(RentalExtension.Status.PENDING, RentalExtension.Status.APPROVED)
    ).update(status=RentalExtension.Status.EXPIRED, updated_at=now)
    contract.invoices.filter(status=RentalInvoice.Status.SCHEDULED).update(
        status=RentalInvoice.Status.CANCELLED, updated_at=now
    )
    ShipPlants.objects.filter(rental_contract=contract, ship_type=ShipPlants.ShipType.RETURN).exclude(
        status__in=(ShipPlants.ShipStatus.DELIVERED, ShipPlants.ShipStatus.CANCELLED)
    ).update(status=ShipPlants.ShipStatus.CANCELLED, updated_at=now)
    contract.status = RentalContract.ContractStatus.SETTLING
    contract.end_date = min(contract.end_date, today)
    contract.save(update_fields=["status", "end_date", "updated_at"])
    order.end_date = contract.end_date
    order.save(update_fields=["end_date", "updated_at"])
