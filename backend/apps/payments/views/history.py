from django.db.models import Q
from django.utils.dateparse import parse_date
from rest_framework import permissions
from rest_framework.generics import GenericAPIView

from apps.payments.models import Refund, Transaction

ENTRY_PAYMENT = "PAYMENT"
ENTRY_REFUND = "REFUND"
REFERENCE_ORDER = "ORDER"
REFERENCE_CONTRACT = "CONTRACT"

_TS = Transaction.TransactionStatus
_RS = Refund.RefundStatus
# Nhóm trạng thái dùng chung cho thanh toán và hoàn tiền: (trạng thái giao dịch, trạng thái hoàn tiền).
STATUS_GROUPS = {
    "SUCCESS": ([_TS.SUCCESS], [_RS.COMPLETED]),
    "PENDING": ([_TS.PENDING], [_RS.PENDING, _RS.APPROVED, _RS.PROCESSING]),
    "FAILED": ([_TS.FAILED, _TS.CANCELLED], [_RS.REJECTED]),
}


def _reference(payment: Transaction) -> tuple[str, str]:
    """Mã đơn mua hoặc mã hợp đồng thuê mà khoản tiền thuộc về."""
    if payment.purchase_order_id:
        return REFERENCE_ORDER, payment.purchase_order.order_code
    contract = (
        payment.rental_contract
        or (payment.rental_invoice.contract if payment.rental_invoice_id else None)
        or (payment.rental_buyout.contract if payment.rental_buyout_id else None)
    )
    if contract:
        return REFERENCE_CONTRACT, contract.contract_code
    return "", ""


def _payment_entry(payment: Transaction) -> dict:
    kind, code = _reference(payment)
    return {
        "id": str(payment.pk),
        "entry": ENTRY_PAYMENT,
        "code": payment.transaction_code,
        "type": payment.transaction_type,
        "type_label": payment.get_transaction_type_display(),
        "status": payment.status,
        "status_label": payment.get_status_display(),
        "method": payment.payment_method,
        "method_label": payment.get_payment_method_display(),
        "amount": str(payment.amount),
        "date": payment.transaction_date.isoformat(),
        "reference_kind": kind,
        "reference_code": code,
        "note": "",
    }


def _refund_entry(refund: Refund) -> dict:
    kind, code = _reference(refund.transaction)
    return {
        "id": str(refund.pk),
        "entry": ENTRY_REFUND,
        "code": refund.refund_code,
        "type": ENTRY_REFUND,
        "type_label": Transaction.TransactionType.REFUND.label,
        "status": refund.status,
        "status_label": refund.get_status_display(),
        "method": refund.method,
        "method_label": refund.get_method_display() if refund.method else "",
        "amount": str(refund.amount),
        "date": (refund.processed_at or refund.created_at).isoformat(),
        "reference_kind": kind,
        "reference_code": code,
        "note": refund.reason,
    }


TRANSACTION_RELATED = (
    "purchase_order",
    "rental_contract",
    "rental_invoice__contract",
    "rental_buyout__contract",
)


class MyPaymentHistoryView(GenericAPIView):
    """Các lần thanh toán và các khoản hoàn tiền của khách đang đăng nhập, mới nhất trước."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        params = request.query_params
        payments = Transaction.objects.filter(user=user).select_related(*TRANSACTION_RELATED)
        refunds = Refund.objects.filter(transaction__user=user).select_related(
            *(f"transaction__{name}" for name in TRANSACTION_RELATED)
        )

        kind = params.get("type")  # một TransactionType, hoặc REFUND cho các khoản hoàn tiền
        include_payments = kind != ENTRY_REFUND
        include_refunds = not kind or kind == ENTRY_REFUND
        if kind and kind != ENTRY_REFUND:
            payments = payments.filter(transaction_type=kind)

        group = params.get("status")
        if group in STATUS_GROUPS:
            payment_statuses, refund_statuses = STATUS_GROUPS[group]
            payments = payments.filter(status__in=payment_statuses)
            refunds = refunds.filter(status__in=refund_statuses)

        date_from = parse_date(params.get("date_from") or "")
        date_to = parse_date(params.get("date_to") or "")
        if date_from:
            payments = payments.filter(transaction_date__date__gte=date_from)
            refunds = refunds.filter(Q(processed_at__date__gte=date_from) | Q(processed_at__isnull=True, created_at__date__gte=date_from))
        if date_to:
            payments = payments.filter(transaction_date__date__lte=date_to)
            refunds = refunds.filter(Q(processed_at__date__lte=date_to) | Q(processed_at__isnull=True, created_at__date__lte=date_to))

        rows = []
        if include_payments:
            rows += [_payment_entry(payment) for payment in payments]
        if include_refunds:
            rows += [_refund_entry(refund) for refund in refunds]
        rows.sort(key=lambda row: row["date"], reverse=True)
        page = self.paginate_queryset(rows)
        return self.get_paginated_response(page)
