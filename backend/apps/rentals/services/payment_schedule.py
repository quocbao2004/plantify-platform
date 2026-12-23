"""Lịch thanh toán của một đơn thuê theo góc nhìn khách: ngày nào trả, trả bao nhiêu.

Gom lần trả đầu, mọi kỳ thuê tháng (đã phát hành hoặc còn dự kiến), gia hạn và khoản cọc được hoàn lúc
kết thúc. Kỳ tháng lấy từ hóa đơn khi hợp đồng đã có hiệu lực; trước đó tính dự kiến theo cùng công thức
lập hóa đơn để con số khách thấy trước đúng bằng con số sẽ phát hành.
"""
from datetime import date, timedelta
from decimal import Decimal

from django.utils import timezone

from apps.payments.models import Transaction
from apps.rentals.constants import invoices as C
from apps.rentals.models import RentalContract, RentalExtension, RentalInvoice, RentalOrder
from apps.rentals.services.asset_assignment import delivery_shipment
from apps.rentals.services.first_payment import first_payment_for, pending_cod
from apps.rentals.services.invoices import billing_periods

RentalStatus = RentalOrder.RentalStatus

# Trạng thái từng dòng: PAID đã trả; DUE đến hạn trả ngay; OVERDUE quá hạn; UPCOMING chưa tới hạn;
# ON_DELIVERY hẹn trả tiền mặt khi nhận cây; REFUND tiền cửa hàng hoàn lại cho khách.
PAID, DUE, OVERDUE, UPCOMING, ON_DELIVERY, REFUND = "PAID", "DUE", "OVERDUE", "UPCOMING", "ON_DELIVERY", "REFUND"

_FIRST_PAID = {RentalStatus.PAID, RentalStatus.PREPARED, RentalStatus.HANDOVER, RentalStatus.ACTIVE, RentalStatus.COMPLETED}


def _line(kind, *, due, amount, status, period=None, start=None, end=None, code="", paid_at=None, note=""):
    return {
        "kind": kind,
        "period": period,
        "period_start": start.isoformat() if start else None,
        "period_end": end.isoformat() if end else None,
        "due_date": due.isoformat() if isinstance(due, date) else due,
        "amount": str(amount),
        "status": status,
        "code": code,
        "paid_at": paid_at.isoformat() if paid_at else None,
        "note": note,
    }


def _first_payment(order: RentalOrder, contract: RentalContract) -> dict:
    amounts = first_payment_for(order)
    note = {"deposit": str(amounts.deposit), "rent": str(amounts.rent), "delivery_fee": str(amounts.delivery_fee)}
    paid = (
        contract.transactions.filter(
            transaction_type=Transaction.TransactionType.RENTAL_DEPOSIT,
            status=Transaction.TransactionStatus.SUCCESS,
        )
        .order_by("-transaction_date")
        .first()
    )
    if paid:
        status, due, paid_at = PAID, paid.transaction_date, paid.transaction_date
    elif order.status in _FIRST_PAID and pending_cod(contract):
        delivery = delivery_shipment(order)
        due = timezone.localdate(delivery.scheduled_date) if delivery and delivery.scheduled_date else contract.start_date
        status, paid_at = ON_DELIVERY, None
    elif order.status in _FIRST_PAID:
        status, due, paid_at = PAID, None, None
    elif order.status == RentalStatus.CONTRACT_SIGNED:
        status, due, paid_at = DUE, order.payment_deadline, None
    else:
        # Còn chờ ký: trả sau khi ký, trước ngày giao.
        status, due, paid_at = UPCOMING, contract.sign_deadline, None
    line = _line(
        "FIRST",
        due=due.isoformat() if hasattr(due, "isoformat") else due,
        amount=amounts.total,
        status=status,
        period=1,
        start=contract.start_date,
        paid_at=paid_at,
    )
    line["breakdown"] = note
    return line


def _invoice_status(invoice: RentalInvoice, today: date) -> str:
    if invoice.status == RentalInvoice.Status.PAID:
        return PAID
    if invoice.status == RentalInvoice.Status.ISSUED:
        return OVERDUE if invoice.due_date < today else DUE
    return UPCOMING


def _monthly(contract: RentalContract, today: date) -> list[dict]:
    invoices = [invoice for invoice in contract.invoices.order_by("period_number") if invoice.status != RentalInvoice.Status.CANCELLED]
    if invoices:
        return [
            _line(
                "INVOICE",
                due=invoice.due_date,
                amount=invoice.amount,
                status=_invoice_status(invoice, today),
                period=invoice.period_number,
                start=invoice.period_start,
                end=invoice.period_end,
                code=invoice.invoice_code,
                paid_at=invoice.paid_at,
                note=f"issue:{invoice.issue_date.isoformat()}",
            )
            for invoice in invoices
        ]
    return [
        _line(
            "INVOICE",
            due=period["start"],
            amount=period["amount"],
            status=UPCOMING,
            period=period["number"],
            start=period["start"],
            end=period["end"],
            note=f"issue:{(period['start'] - timedelta(days=C.ISSUE_DAYS_BEFORE)).isoformat()}",
        )
        for period in billing_periods(contract)[1:]
    ]


def _extensions(contract: RentalContract) -> list[dict]:
    shown = {RentalExtension.Status.APPROVED: DUE, RentalExtension.Status.PAID: PAID}
    return [
        _line(
            "EXTENSION",
            due=extension.start_date or extension.previous_end_date + timedelta(days=1),
            amount=extension.amount,
            status=shown[extension.status],
            start=extension.start_date or extension.previous_end_date + timedelta(days=1),
            end=extension.new_end_date,
            paid_at=extension.paid_at,
            note=str(extension.months),
        )
        for extension in contract.extensions.filter(status__in=shown).order_by("previous_end_date")
    ]


def payment_schedule(order: RentalOrder) -> dict:
    """Các dòng sắp theo ngày, cùng tổng đã trả và còn phải trả; rỗng khi chưa có hợp đồng hoặc đơn đã hủy."""
    contract = getattr(order, "contract", None)
    if contract is None or order.status in (RentalStatus.PENDING, RentalStatus.CANCELLED):
        return {"items": [], "paid_total": "0", "remaining_total": "0", "payment_plan": order.payment_plan}
    today = timezone.localdate()
    items = [_first_payment(order, contract), *_monthly(contract, today), *_extensions(contract)]
    if order.status != RentalStatus.COMPLETED and contract.deposit_amount:
        items.append(_line("DEPOSIT_REFUND", due=contract.end_date, amount=contract.deposit_amount, status=REFUND))
    items.sort(key=lambda item: (item["due_date"] or "9999")[:10])
    paid = sum((Decimal(item["amount"]) for item in items if item["status"] == PAID), Decimal("0"))
    remaining = sum(
        (Decimal(item["amount"]) for item in items if item["status"] in (DUE, OVERDUE, UPCOMING, ON_DELIVERY)),
        Decimal("0"),
    )
    return {
        "items": items,
        "paid_total": str(paid),
        "remaining_total": str(remaining),
        "payment_plan": order.payment_plan,
    }
