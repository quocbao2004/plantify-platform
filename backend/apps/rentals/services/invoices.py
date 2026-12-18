"""Hóa đơn hằng tháng (BR-12) và xử lý chậm thanh toán (BR-13).

Lịch các kỳ được lập một lần khi hợp đồng có hiệu lực, theo giá đã chốt lúc đặt (BR-05). Kỳ 1 đã nằm trong
lần thanh toán đầu nên hóa đơn bắt đầu từ kỳ 2; gia hạn trả trước một lần nên không sinh hóa đơn.
"""
import logging
import secrets
from datetime import date, timedelta
from decimal import Decimal
from smtplib import SMTPException

from django.core.mail import send_mail
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.payments.models import Transaction
from apps.rentals.constants import invoices as C
from apps.rentals.constants.orders import PaymentPlan
from apps.rentals.models import MaintenanceTask, RentalContract, RentalExtension, RentalInvoice, RentalOrder
from apps.rentals.services.rental_requests import _term_amount, discount_rate_for, to_dong
from apps.rentals.utils.rental_periods import rental_end_date, split_rental_term
from apps.notifications import messages as N
from apps.notifications.services import notify, notify_admins
from config.exceptions import ConflictError

RENTALS_LINK = "/orders?tab=RENTALS"
ADMIN_LINK = "/admin/invoices"

logger = logging.getLogger("plantify")


def format_vnd(amount: Decimal) -> str:
    return f"{amount:,.0f}".replace(",", ".") + " đ"

Status = RentalInvoice.Status
OPEN = (Status.SCHEDULED, Status.ISSUED)


def _billing_end(contract: RentalContract) -> date:
    """Ngày cuối của kỳ thuê đã ký: gia hạn trả trước nên không tính vào lịch hóa đơn."""
    first_extension = (
        contract.extensions.filter(status=RentalExtension.Status.PAID).order_by("previous_end_date").first()
    )
    return first_extension.previous_end_date if first_extension else contract.end_date


def billing_periods(contract: RentalContract) -> list[dict]:
    """Mọi kỳ của hợp đồng trả theo tháng, kể cả kỳ 1; rỗng nếu trả trước."""
    order = contract.rental_order
    start, end = contract.start_date, _billing_end(contract)
    months, days = split_rental_term(start, end)
    if order.payment_plan != PaymentPlan.MONTHLY or months == 0:
        return []
    rate = discount_rate_for(months, PaymentPlan.MONTHLY)
    lines = [to_dong(line.rental_price * line.quantity * (1 - rate)) for line in order.details.all()]
    monthly = sum(lines, Decimal("0"))
    periods = []
    for number in range(1, months + 1):
        period_start = start if number == 1 else rental_end_date(start, number - 1) + timedelta(days=1)
        periods.append(
            {"number": number, "start": period_start, "end": rental_end_date(start, number), "amount": monthly}
        )
    if days:
        periods.append(
            {
                "number": months + 1,
                "start": rental_end_date(start, months) + timedelta(days=1),
                "end": end,
                "amount": sum((_term_amount(line, 0, days) for line in lines), Decimal("0")),
            }
        )
    # Các kỳ cộng lại đúng bằng tổng tiền thuê đã ký; lệch do làm tròn thì dồn vào kỳ cuối.
    gap = contract.total_value - sum(period["amount"] for period in periods)
    if gap and len(periods) > 1:
        periods[-1]["amount"] += gap
    return periods


def _invoice_code(contract: RentalContract, number: int) -> str:
    return f"{C.INVOICE_CODE_PREFIX}-{contract.contract_code.split('-', 1)[-1]}-K{number:02d}"


@transaction.atomic
def ensure_invoice_schedule(contract: RentalContract) -> list[RentalInvoice]:
    """Lập lịch hóa đơn kỳ 2 trở đi; gọi nhiều lần không tạo trùng."""
    contract = RentalContract.objects.select_for_update(of=("self",)).select_related("rental_order").get(pk=contract.pk)
    if contract.invoices.exists():
        return list(contract.invoices.all())
    invoices = [
        RentalInvoice(
            contract=contract,
            invoice_code=_invoice_code(contract, period["number"]),
            period_number=period["number"],
            period_start=period["start"],
            period_end=period["end"],
            amount=period["amount"],
            issue_date=period["start"] - timedelta(days=C.ISSUE_DAYS_BEFORE),
            due_date=period["start"],
        )
        for period in billing_periods(contract)[1:]
    ]
    return RentalInvoice.objects.bulk_create(invoices)


def days_overdue(invoice: RentalInvoice, today: date | None = None) -> int:
    if invoice.status != Status.ISSUED:
        return 0
    return max(((today or timezone.localdate()) - invoice.due_date).days, 0)


def rent_owed(contract: RentalContract) -> Decimal:
    """Tiền thuê đã phát hành mà khách chưa trả: trừ vào cọc khi quyết toán."""
    return contract.invoices.filter(status=Status.ISSUED).aggregate(total=Sum("amount"))["total"] or Decimal("0")


def _notify(contract: RentalContract, subject: str, body: str) -> bool:
    customer = contract.rental_order.user
    try:
        send_mail(subject, body, None, [customer.email])
    except (SMTPException, OSError):
        logger.exception("Invoice email for %s could not be sent", contract.contract_code)
        return False
    return True


def _fields(invoice: RentalInvoice, today: date) -> dict:
    contract = invoice.contract
    return {
        "name": contract.rental_order.user.full_name,
        "contract": contract.contract_code,
        "code": invoice.invoice_code,
        "period": invoice.period_number,
        "start": f"{invoice.period_start:%d/%m/%Y}",
        "end": f"{invoice.period_end:%d/%m/%Y}",
        "amount": format_vnd(invoice.amount),
        "due": f"{invoice.due_date:%d/%m/%Y}",
        "days": days_overdue(invoice, today),
        "level": invoice.reminder_level,
        "terminate": f"{invoice.due_date + timedelta(days=C.TERMINATE_DAYS):%d/%m/%Y}",
    }


def issue_due_invoices(today: date | None = None) -> int:
    """BR-12: phát hành và gửi email các hóa đơn đến ngày phát hành của hợp đồng còn hiệu lực."""
    today = today or timezone.localdate()
    invoices = RentalInvoice.objects.select_related("contract__rental_order__user").filter(
        status=Status.SCHEDULED,
        issue_date__lte=today,
        contract__status=RentalContract.ContractStatus.ACTIVE,
    )
    issued = 0
    for invoice in invoices:
        updated = RentalInvoice.objects.filter(pk=invoice.pk, status=Status.SCHEDULED).update(
            status=Status.ISSUED, issued_at=timezone.now(), updated_at=timezone.now()
        )
        if not updated:
            continue
        invoice.status = Status.ISSUED
        fields = _fields(invoice, today)
        _notify(invoice.contract, C.ISSUED_SUBJECT.format(**fields), C.ISSUED_BODY.format(**fields))
        notify(
            invoice.contract.rental_order.user,
            kind="INVOICE_ISSUED",
            title=N.INVOICE_ISSUED(**fields),
            body=invoice.invoice_code,
            link=RENTALS_LINK,
        )
        issued += 1
    return issued


def _terminate_for_debt(invoice: RentalInvoice, today: date) -> None:
    """BR-13 (+15 ngày): hợp đồng kết thúc hôm nay; lịch tự động tạo vận đơn thu hồi như khi hết hạn."""
    from apps.rentals.services.care_scheduler import cancel_future_maintenance_tasks

    with transaction.atomic():
        order = RentalOrder.objects.select_for_update().get(pk=invoice.contract.rental_order_id)
        contract = RentalContract.objects.select_for_update().get(pk=invoice.contract_id)
        if contract.status != RentalContract.ContractStatus.ACTIVE or contract.terminated_for_debt_at:
            return
        now = timezone.now()
        contract.terminated_for_debt_at = now
        contract.end_date = min(contract.end_date, today)
        contract.save(update_fields=["terminated_for_debt_at", "end_date", "updated_at"])
        order.end_date = contract.end_date
        order.save(update_fields=["end_date", "updated_at"])
        # Kỳ chưa bắt đầu thì không thu; kỳ đã phát hành mà chưa trả vẫn là nợ.
        contract.invoices.filter(status=Status.SCHEDULED).update(status=Status.CANCELLED, updated_at=now)
        contract.extensions.filter(
            status__in=(RentalExtension.Status.PENDING, RentalExtension.Status.APPROVED)
        ).update(status=RentalExtension.Status.EXPIRED, updated_at=now)
        cancel_future_maintenance_tasks(contract)
    fields = _fields(invoice, today) | {"owed": format_vnd(rent_owed(contract))}
    _notify(contract, C.TERMINATED_SUBJECT.format(**fields), C.TERMINATED_BODY.format(**fields))
    title = N.CONTRACT_TERMINATED(**fields)
    notify(contract.rental_order.user, kind="CONTRACT_TERMINATED", title=title, link=RENTALS_LINK)
    notify_admins(kind="CONTRACT_TERMINATED", title=title, link="/admin/closings")


def process_overdue_invoices(today: date | None = None) -> dict:
    """BR-13: nhắc ở +1 và +3 ngày, tạm ngừng chăm sóc ở +7, chấm dứt hợp đồng ở +15."""
    today = today or timezone.localdate()
    stats = {"reminders_sent": 0, "care_suspended": 0, "terminated": 0}
    overdue = (
        RentalInvoice.objects.select_related("contract__rental_order__user")
        .filter(
            status=Status.ISSUED,
            due_date__lt=today,
            contract__status=RentalContract.ContractStatus.ACTIVE,
        )
        .order_by("due_date")
    )
    for invoice in overdue:
        contract = invoice.contract
        days = days_overdue(invoice, today)
        if days >= C.TERMINATE_DAYS:
            if not contract.terminated_for_debt_at:
                _terminate_for_debt(invoice, today)
                stats["terminated"] += 1
            continue
        if days >= C.SUSPEND_CARE_DAYS and not contract.care_suspended_at:
            RentalContract.objects.filter(pk=contract.pk, care_suspended_at__isnull=True).update(
                care_suspended_at=timezone.now(), updated_at=timezone.now()
            )
            contract.care_suspended_at = timezone.now()
            fields = _fields(invoice, today)
            _notify(contract, C.SUSPENDED_SUBJECT.format(**fields), C.SUSPENDED_BODY.format(**fields))
            notify(contract.rental_order.user, kind="CARE_SUSPENDED", title=N.CARE_SUSPENDED(**fields), link=RENTALS_LINK)
            notify_admins(kind="CARE_SUSPENDED", title=N.CARE_SUSPENDED(**fields), link=ADMIN_LINK)
            stats["care_suspended"] += 1
        level = 2 if days >= C.SECOND_REMINDER_DAYS else 1
        if invoice.reminder_level < level:
            invoice.reminder_level = level
            fields = _fields(invoice, today)
            if _notify(contract, C.REMINDER_SUBJECT.format(**fields), C.REMINDER_BODY.format(**fields)):
                RentalInvoice.objects.filter(pk=invoice.pk).update(reminder_level=level, updated_at=timezone.now())
                stats["reminders_sent"] += 1
                notify(contract.rental_order.user, kind="INVOICE_LATE", title=N.INVOICE_LATE(**fields), link=RENTALS_LINK)
                if level == 2:
                    notify_admins(kind="INVOICE_CALL", title=N.INVOICE_CALL(**fields), link=ADMIN_LINK)
    return stats


def ensure_schedules_for_active_contracts() -> int:
    """Lập lịch cho hợp đồng trả theo tháng đang hiệu lực mà chưa có hóa đơn (hợp đồng có trước tính năng này)."""
    contracts = RentalContract.objects.filter(
        status=RentalContract.ContractStatus.ACTIVE,
        rental_order__payment_plan=PaymentPlan.MONTHLY,
        invoices__isnull=True,
    )
    return sum(1 for contract in contracts if ensure_invoice_schedule(contract))


def ensure_care_allowed(task: MaintenanceTask) -> None:
    """BR-13 (+7 ngày): hợp đồng nợ tiền thuê thì tạm ngừng chăm sóc tới khi khách trả."""
    if task.rental_contract_id and RentalContract.objects.filter(
        pk=task.rental_contract_id, care_suspended_at__isnull=False
    ).exists():
        raise ConflictError(C.CARE_SUSPENDED_ERROR)


def _resume_care_if_clear(contract: RentalContract) -> None:
    today = timezone.localdate()
    still_late = contract.invoices.filter(
        status=Status.ISSUED, due_date__lte=today - timedelta(days=C.SUSPEND_CARE_DAYS)
    ).exists()
    if contract.care_suspended_at and not still_late:
        contract.care_suspended_at = None
        contract.save(update_fields=["care_suspended_at", "updated_at"])


def payable_invoice(invoice: RentalInvoice) -> RentalInvoice:
    if invoice.status != Status.ISSUED:
        raise ConflictError(C.NOT_PAYABLE_ERROR if invoice.status != Status.SCHEDULED else C.NOT_ISSUED_ERROR)
    if hasattr(invoice.contract, "settlement"):
        raise ConflictError(C.SETTLED_ERROR)
    return invoice


def _mark_paid(invoice: RentalInvoice, *, method: str, note: str = "") -> None:
    invoice.status = Status.PAID
    invoice.paid_at = timezone.now()
    invoice.payment_method = method
    invoice.payment_note = note
    invoice.save(update_fields=["status", "paid_at", "payment_method", "payment_note", "updated_at"])
    _resume_care_if_clear(RentalContract.objects.select_for_update().get(pk=invoice.contract_id))


def mark_invoice_paid(payment: Transaction) -> None:
    """Gọi khi VNPay xác nhận tiền (đơn thuê đã khóa)."""
    invoice = RentalInvoice.objects.select_for_update().get(pk=payment.rental_invoice_id)
    if invoice.status != Status.ISSUED or hasattr(invoice.contract, "settlement"):
        # Tiền về khi hóa đơn đã trả hoặc đã trừ cọc: cần hoàn lại cho khách.
        logger.warning("Invoice %s was paid while %s", invoice.invoice_code, invoice.status)
        return
    _mark_paid(invoice, method=Transaction.PaymentMethod.VNPAY)


@transaction.atomic
def record_manual_payment(invoice: RentalInvoice, *, user, method: str, note: str = "") -> RentalInvoice:
    """Admin ghi nhận khách đã chuyển khoản hoặc trả tiền mặt."""
    if method not in (Transaction.PaymentMethod.BANK_TRANSFER, Transaction.PaymentMethod.CASH):
        raise ConflictError(C.MARK_PAID_METHOD_ERROR)
    order = RentalOrder.objects.select_for_update().get(pk=invoice.contract.rental_order_id)
    invoice = payable_invoice(RentalInvoice.objects.select_for_update(of=("self",)).select_related("contract").get(pk=invoice.pk))
    Transaction.objects.create(
        user=order.user,
        rental_contract=invoice.contract,
        rental_invoice=invoice,
        transaction_code=f"MI{timezone.localdate():%Y%m%d}{secrets.token_hex(5).upper()}",
        amount=invoice.amount,
        transaction_type=Transaction.TransactionType.RENTAL_INVOICE,
        payment_method=method,
        status=Transaction.TransactionStatus.SUCCESS,
        payment_gateway_response={"recorded_by": str(user.pk), "note": note.strip()},
    )
    _mark_paid(invoice, method=method, note=note.strip())
    return invoice
