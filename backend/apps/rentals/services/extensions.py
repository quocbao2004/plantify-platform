"""End of the rental term: reminders (BR-20) and extensions approved by the manager and paid by VNPay (BR-21)."""
import logging
from datetime import date, timedelta
from decimal import Decimal
from smtplib import SMTPException

from django.core.mail import send_mail
from django.db import transaction
from django.db.models import Max
from django.utils import timezone

from apps.rentals.constants.extensions import (
    EXTENSION_MONTHS,
    MONTHS_ERROR,
    NOT_ACTIVE_ERROR,
    NOT_PENDING_ERROR,
    OPEN_EXTENSION_ERROR,
    REASON_REQUIRED_ERROR,
    REMINDER_BODY,
    REMINDER_DAYS,
    REMINDER_SUBJECT,
    REQUEST_BEFORE_DAYS,
    TOO_LATE_ERROR,
)
from apps.rentals.constants.orders import BILLING_DAYS_PER_MONTH, MAX_RENTAL_MONTHS, MIN_RENTAL_DAYS, PaymentPlan
from apps.rentals.models import MaintenanceTask, RentalContract, RentalExtension, RentalOrder, ShipPlants
from apps.rentals.services.care_scheduler import generate_maintenance_schedule
from apps.rentals.services.rental_requests import discount_rate_for, to_dong
from apps.rentals.utils.rental_periods import rental_end_date, split_rental_term
from config.exceptions import BusinessRuleError, ConflictError

logger = logging.getLogger("plantify")

Status = RentalExtension.Status
OPEN = (Status.PENDING, Status.APPROVED)


def request_deadline(contract: RentalContract):
    return contract.end_date - timedelta(days=REQUEST_BEFORE_DAYS)


def extension_amount(contract: RentalContract, months: int) -> Decimal:
    """Same prices as when the order was sent (BR-05), paid up front for the new term."""
    rate = discount_rate_for(months, PaymentPlan.PREPAID)
    monthly = sum(
        (to_dong(line.rental_price * line.quantity * (1 - rate)) for line in contract.rental_order.details.all()),
        Decimal("0"),
    )
    return monthly * months


def extension_period_quote(contract: RentalContract, start_date: date, end_date: date) -> dict:
    if start_date <= contract.end_date:
        raise BusinessRuleError("Ngày bắt đầu gia hạn phải sau ngày kết thúc hợp đồng hiện tại.")
    if (end_date - start_date).days + 1 < MIN_RENTAL_DAYS:
        raise BusinessRuleError(f"Kỳ gia hạn tối thiểu {MIN_RENTAL_DAYS} ngày.")
    if end_date > rental_end_date(start_date, MAX_RENTAL_MONTHS):
        raise BusinessRuleError(f"Kỳ gia hạn tối đa {MAX_RENTAL_MONTHS} tháng.")
    months, days = split_rental_term(start_date, end_date)
    rate = discount_rate_for(months, PaymentPlan.PREPAID)
    monthly_lines = [
        to_dong(line.rental_price * line.quantity * (1 - rate))
        for line in contract.rental_order.details.all()
    ]
    amount = sum((line * months + to_dong(line * days / BILLING_DAYS_PER_MONTH) for line in monthly_lines), Decimal("0"))
    return {"months": months, "days": days, "amount": amount}


@transaction.atomic
def request_extension(
    contract: RentalContract, *, months: int | None = None, start_date: date | None = None,
    end_date: date | None = None, note: str = "",
) -> RentalExtension:
    contract = RentalContract.objects.select_for_update(of=("self",)).select_related("rental_order").get(pk=contract.pk)
    if contract.status != RentalContract.ContractStatus.ACTIVE:
        raise ConflictError(NOT_ACTIVE_ERROR)
    if start_date is None or end_date is None:
        if months not in EXTENSION_MONTHS:
            raise BusinessRuleError(MONTHS_ERROR)
        start_date = contract.end_date + timedelta(days=1)
        end_date = rental_end_date(start_date, months)
    quote = extension_period_quote(contract, start_date, end_date)
    if timezone.localdate() > request_deadline(contract):
        raise BusinessRuleError(TOO_LATE_ERROR)
    if contract.extensions.filter(status__in=OPEN).exists():
        raise ConflictError(OPEN_EXTENSION_ERROR)
    return RentalExtension.objects.create(
        contract=contract,
        months=quote["months"],
        previous_end_date=contract.end_date,
        start_date=start_date,
        new_end_date=end_date,
        amount=quote["amount"],
        customer_note=note.strip(),
    )


def _lock_pending(extension: RentalExtension) -> RentalExtension:
    extension = RentalExtension.objects.select_for_update(of=("self",)).select_related("contract").get(pk=extension.pk)
    if extension.status != Status.PENDING:
        raise ConflictError(NOT_PENDING_ERROR)
    return extension


@transaction.atomic
def approve_extension(extension: RentalExtension, *, user) -> RentalExtension:
    extension = _lock_pending(extension)
    if extension.contract.status != RentalContract.ContractStatus.ACTIVE:
        raise ConflictError(NOT_ACTIVE_ERROR)
    extension.status = Status.APPROVED
    extension.reviewed_by = user
    extension.reviewed_at = timezone.now()
    extension.save(update_fields=["status", "reviewed_by", "reviewed_at", "updated_at"])
    return extension


@transaction.atomic
def reject_extension(extension: RentalExtension, *, user, reason: str) -> RentalExtension:
    """Not extended: the plants are collected on the end date."""
    reason = reason.strip()
    if not reason:
        raise BusinessRuleError(REASON_REQUIRED_ERROR)
    extension = _lock_pending(extension)
    extension.status = Status.REJECTED
    extension.reviewed_by = user
    extension.reviewed_at = timezone.now()
    extension.reject_reason = reason
    extension.save(update_fields=["status", "reviewed_by", "reviewed_at", "reject_reason", "updated_at"])
    return extension


def payable_extension(contract: RentalContract) -> RentalExtension | None:
    """An approved extension the customer can still pay: until the last day of the current term."""
    extension = contract.extensions.filter(status=Status.APPROVED).first()
    if extension is None or extension.previous_end_date != contract.end_date:
        return None
    if timezone.localdate() > extension.previous_end_date:
        return None
    return extension


def mark_extension_paid(order: RentalOrder) -> None:
    """Called with the order locked, once VNPay confirms the money for the new term."""
    contract = RentalContract.objects.select_for_update().get(rental_order=order)
    extension = contract.extensions.select_for_update().filter(status=Status.APPROVED).first()
    if (
        extension is None
        or extension.previous_end_date != contract.end_date
        or contract.status != RentalContract.ContractStatus.ACTIVE
    ):
        # Tiền về khi gia hạn đã hết hạn thanh toán: cần hoàn lại cho khách.
        logger.warning("Extension paid for contract %s without an approved extension", contract.contract_code)
        return
    now = timezone.now()
    extension.status = Status.PAID
    extension.paid_at = now
    extension.save(update_fields=["status", "paid_at", "updated_at"])

    contract.end_date = extension.new_end_date
    contract.expiry_reminder_days = None
    contract.save(update_fields=["end_date", "expiry_reminder_days", "updated_at"])
    order.end_date = extension.new_end_date
    order.save(update_fields=["end_date", "updated_at"])
    # Vận đơn thu hồi tạo sẵn lúc hết hạn không còn cần nữa.
    ShipPlants.objects.filter(
        rental_contract=contract,
        ship_type=ShipPlants.ShipType.RETURN,
        status__in=(ShipPlants.ShipStatus.PENDING, ShipPlants.ShipStatus.ASSIGNED),
    ).update(status=ShipPlants.ShipStatus.CANCELLED, updated_at=now)
    anchor = _care_anchor(contract, extension.previous_end_date)
    if extension.start_date and extension.start_date > extension.previous_end_date + timedelta(days=1):
        anchor = extension.start_date
    generate_maintenance_schedule(contract, from_date=anchor)


def _care_anchor(contract: RentalContract, fallback):
    """Kỳ mới nối tiếp chu kỳ từ lượt định kỳ cuối, để không hở quá một chu kỳ quanh ngày gia hạn."""
    last = (
        contract.maintenance_tasks.filter(task_type=MaintenanceTask.TaskType.PERIODIC_CARE)
        .exclude(status=MaintenanceTask.TaskStatus.CANCELLED)
        .aggregate(last=Max("scheduled_date"))["last"]
    )
    return timezone.localdate(last) if last else fallback


def expire_extensions(today=None) -> int:
    """Extensions not reviewed or not paid by the last day of the term lapse; the plants are collected."""
    today = today or timezone.localdate()
    return RentalExtension.objects.filter(status__in=OPEN, previous_end_date__lt=today).update(
        status=Status.EXPIRED, updated_at=timezone.now()
    )


def due_reminder(contract: RentalContract, today) -> int | None:
    days_left = (contract.end_date - today).days
    if days_left < 0:
        return None
    due = [mark for mark in REMINDER_DAYS if days_left <= mark]
    if not due:
        return None
    mark = min(due)
    if contract.expiry_reminder_days is not None and contract.expiry_reminder_days <= mark:
        return None
    return mark


def send_expiry_reminders(today=None) -> int:
    """BR-20: one email at 14, 7 and 3 days before the end, unless an extension is already under way."""
    today = today or timezone.localdate()
    contracts = (
        RentalContract.objects.select_related("rental_order__user")
        .filter(
            status=RentalContract.ContractStatus.ACTIVE,
            end_date__gte=today,
            end_date__lte=today + timedelta(days=max(REMINDER_DAYS)),
        )
        .exclude(extensions__status__in=OPEN)
    )
    sent = 0
    for contract in contracts:
        mark = due_reminder(contract, today)
        if mark is None:
            continue
        customer = contract.rental_order.user
        days_left = (contract.end_date - today).days
        try:
            send_mail(
                REMINDER_SUBJECT.format(contract=contract.contract_code, days=days_left),
                REMINDER_BODY.format(
                    name=customer.full_name,
                    contract=contract.contract_code,
                    end_date=f"{contract.end_date:%d/%m/%Y}",
                    days=days_left,
                    deadline=f"{request_deadline(contract):%d/%m/%Y}",
                ),
                None,
                [customer.email],
            )
        except (SMTPException, OSError):
            logger.exception("Expiry reminder for %s could not be sent", contract.contract_code)
            continue
        RentalContract.objects.filter(pk=contract.pk).update(expiry_reminder_days=mark)
        sent += 1
    return sent
