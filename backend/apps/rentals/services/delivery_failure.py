"""Deliveries the customer did not receive: book again, then cancel and refund (BR-25, section 4.7)."""
import secrets
from datetime import date, timedelta

from django.db import transaction
from django.utils import timezone

from apps.catalog.models import PlantAsset
from apps.payments.models import Refund, Transaction
from apps.rentals.constants.delivery_failure import (
    FAILURE_NOT_ALLOWED_ERROR,
    FAILURE_NOTE,
    FAILURE_NOTE_REQUIRED_ERROR,
    MAX_REDELIVERIES,
    REDELIVERY_BUSINESS_DAYS,
    REFUND_NOT_PENDING_ERROR,
    REFUND_REASON,
    RENT_REFUND_RATE,
    UNDELIVERABLE_REASON,
    FailureReason,
)
from apps.rentals.models import RentalContract, RentalOrder, ShipPlants
from apps.rentals.services.care_scheduler import cancel_future_maintenance_tasks
from apps.rentals.services.first_payment import cancel_cod, first_payment_for
from apps.rentals.services.handover import HANDOVER_SHIPMENT, _lock
from apps.rentals.services.rental_requests import to_dong
from config.exceptions import BusinessRuleError, ConflictError

RentalStatus = RentalOrder.RentalStatus
ShipStatus = ShipPlants.ShipStatus


def add_business_days(start: date, days: int) -> date:
    current = start
    while days > 0:
        current += timedelta(days=1)
        if current.weekday() < 5:
            days -= 1
    return current


def latest_delivery_date(order: RentalOrder) -> date:
    """Lần giao đầu không sau ngày bắt đầu; giao lại được thêm 2 ngày làm việc."""
    if order.failed_deliveries == 0 and not order.handovers.exists():
        return order.start_date
    return max(order.start_date, add_business_days(timezone.localdate(), REDELIVERY_BUSINESS_DAYS))


def pays_redelivery_fee(order: RentalOrder) -> bool:
    return order.failed_deliveries >= MAX_REDELIVERIES


def deposit_transaction(contract: RentalContract) -> Transaction | None:
    return (
        Transaction.objects.filter(
            rental_contract=contract,
            transaction_type=Transaction.TransactionType.RENTAL_DEPOSIT,
            status=Transaction.TransactionStatus.SUCCESS,
        )
        .order_by("-transaction_date")
        .first()
    )


def order_refund(order: RentalOrder) -> Refund | None:
    contract = getattr(order, "contract", None)
    if contract is None:
        return None
    return Refund.objects.filter(transaction__rental_contract=contract).order_by("-created_at").first()


@transaction.atomic
def report_failed_delivery(shipment: ShipPlants, *, user, reason: str, note: str = "") -> RentalOrder:
    """The delivery staff could not hand the plants over; the third failure cancels the order."""
    note = note.strip()
    if reason == FailureReason.OTHER and not note:
        raise BusinessRuleError(FAILURE_NOTE_REQUIRED_ERROR)
    shipment, order = _lock(shipment.pk)
    if shipment.status not in HANDOVER_SHIPMENT or order.status != RentalStatus.PREPARED:
        raise ConflictError(FAILURE_NOT_ALLOWED_ERROR)

    order.failed_deliveries += 1
    label = FailureReason(reason).label
    order.last_failure_reason = f"{label}: {note}" if note else label
    shipment.status = ShipStatus.CANCELLED
    shipment.shipper_notes = note
    shipment.admin_notes = FAILURE_NOTE.format(count=order.failed_deliveries, reason=order.last_failure_reason)
    shipment.save(update_fields=["status", "shipper_notes", "admin_notes", "updated_at"])

    if order.failed_deliveries > MAX_REDELIVERIES:
        _cancel_undeliverable(order, user=user)
    else:
        # Cây vẫn giữ cho đơn; admin hẹn lại ngày giao bằng màn gán cây.
        order.save(update_fields=["failed_deliveries", "last_failure_reason", "updated_at"])
    return order


def _cancel_undeliverable(order: RentalOrder, *, user) -> None:
    contract = RentalContract.objects.select_for_update().get(pk=order.contract.pk)
    PlantAsset.objects.filter(
        pk__in=order.assets.values("asset_id"), status=PlantAsset.AssetStatus.RESERVED
    ).update(status=PlantAsset.AssetStatus.AVAILABLE, updated_at=timezone.now())
    contract.status = RentalContract.ContractStatus.TERMINATED
    contract.save(update_fields=["status", "updated_at"])
    cancel_future_maintenance_tasks(contract)
    order.status = RentalStatus.CANCELLED
    order.cancel_reason = UNDELIVERABLE_REASON.format(count=order.failed_deliveries)
    order.save(update_fields=["status", "cancel_reason", "failed_deliveries", "last_failure_reason", "updated_at"])

    cancel_cod(contract)
    paid = deposit_transaction(contract)
    if paid is None:
        return
    amounts = first_payment_for(order)
    rent_back = to_dong(amounts.rent * RENT_REFUND_RATE)
    Refund.objects.create(
        transaction=paid,
        refund_code=f"HT{timezone.localdate():%Y%m%d}{secrets.token_hex(3).upper()}",
        amount=amounts.deposit + rent_back,
        reason=REFUND_REASON.format(deposit=amounts.deposit, rent=rent_back, code=order.order_code),
    )


@transaction.atomic
def complete_refund(order: RentalOrder, *, user, notes: str = "") -> Refund:
    """The admin has sent the money back by the original payment method (BR-08)."""
    refund = order_refund(order)
    if refund is None:
        raise ConflictError(REFUND_NOT_PENDING_ERROR)
    refund = Refund.objects.select_for_update().get(pk=refund.pk)
    if refund.status != Refund.RefundStatus.PENDING:
        raise ConflictError(REFUND_NOT_PENDING_ERROR)
    refund.status = Refund.RefundStatus.COMPLETED
    refund.processed_by = user
    refund.processed_at = timezone.now()
    refund.notes = notes.strip()
    refund.save(update_fields=["status", "processed_by", "processed_at", "notes", "updated_at"])
    return refund
