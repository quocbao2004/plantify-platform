"""Yêu cầu hủy đơn đang chuẩn bị: khách gửi, admin duyệt, tiền đã trả được ghi thành khoản cần hoàn."""

from django.db import transaction

from apps.notifications.messages import (
    CANCEL_REFUND_ACCOUNT_NEEDED,
    CANCEL_REFUND_ACCOUNT_NEEDED_BODY,
    CANCEL_REFUND_ACCOUNT_UPDATED,
    CANCEL_REQUEST_NEW,
    CANCEL_REQUEST_REFUNDED,
    CANCEL_REQUEST_REJECTED,
)
from apps.notifications.services import notify, notify_admins
from apps.orders.constants.returns import (
    CANCEL_REFUND_MISSING_ERROR,
    CANCEL_REQUEST_ORDER_MOVED_ERROR,
)
from apps.orders.models import PurchaseOrder, ReturnRequest
from apps.orders.services.checkout import restore_stock, update_order_status
from apps.orders.services.shipment import cancel_shipments_for_purchase_order
from apps.payments.models import Refund, Transaction
from apps.payments.services.refunds import clean_account_number, run_refund_action
from apps.payments.services.vnpay import purchase_payment
from config.exceptions import ConflictError

# PAID và PROCESSING cùng là bước "Đang chuẩn bị"; đã giao thì khách dùng đổi / trả.
CANCEL_REQUEST_ORDER_STATUSES = (
    PurchaseOrder.OrderStatus.PAID,
    PurchaseOrder.OrderStatus.PROCESSING,
)
ORDERS_LINK = "/account/orders"


def paid_transaction(order) -> Transaction | None:
    """Giao dịch đã thu tiền của đơn, None nếu chưa thu đồng nào (đơn COD chưa giao)."""
    payment = purchase_payment(order)
    if payment is not None and payment.status == Transaction.TransactionStatus.SUCCESS:
        return payment
    return None


def _refund_code(cancel_request: ReturnRequest) -> str:
    return f"RF-{cancel_request.return_code}"


def notify_cancel_requested(cancel_request: ReturnRequest) -> None:
    notify_admins(
        kind="ORDER_CANCEL_REQUEST",
        title=CANCEL_REQUEST_NEW(cancel_request.order.order_code),
        body=cancel_request.get_reason_display(),
        link="/admin/returns",
    )


def approve_cancel_request(cancel_request: ReturnRequest, *, user) -> str:
    """Hủy đơn, trả cây về kho và trả về trạng thái mới của yêu cầu. Gọi trong transaction."""
    order = PurchaseOrder.objects.select_for_update().get(pk=cancel_request.order_id)
    if order.status not in CANCEL_REQUEST_ORDER_STATUSES:
        raise ConflictError(CANCEL_REQUEST_ORDER_MOVED_ERROR)

    payment = paid_transaction(order)
    if payment is None:
        if not update_order_status(order.pk, PurchaseOrder.OrderStatus.CANCELLED):
            raise ConflictError(CANCEL_REQUEST_ORDER_MOVED_ERROR)
        # Chưa thu tiền thì không có gì để hoàn, hủy xong là xong.
        return ReturnRequest.ReturnStatus.COMPLETED

    restore_stock(order)
    cancel_shipments_for_purchase_order(order)
    # Giao dịch gốc vẫn là "Thành công" vì tiền đã về; khoản trả lại nằm ở Refund.
    Refund.objects.create(
        transaction=payment,
        refund_code=_refund_code(cancel_request),
        amount=payment.amount,
        reason=f"Hủy đơn {order.order_code}: {cancel_request.get_reason_display()}",
        status=Refund.RefundStatus.APPROVED,
        processed_by=user,
    )
    order.status = PurchaseOrder.OrderStatus.CANCELLED
    order.save(update_fields=["status", "updated_at"])
    return ReturnRequest.ReturnStatus.APPROVED


def cancel_refund(cancel_request: ReturnRequest, order: PurchaseOrder | None = None) -> Refund | None:
    """Khoản hoàn của yêu cầu hủy; đọc qua đơn để dùng được dữ liệu đã prefetch."""
    code = _refund_code(cancel_request)
    for payment in (order or cancel_request.order).transactions.all():
        for refund in payment.refunds.all():
            if refund.refund_code == code:
                return refund
    return None


def _lock_refund(cancel_request: ReturnRequest) -> Refund:
    # Giữ khóa trong lúc gọi VNPay để hai lần bấm không gửi hai lệnh hoàn.
    locked = ReturnRequest.objects.select_for_update().get(pk=cancel_request.pk)
    refund = Refund.objects.select_for_update().filter(refund_code=_refund_code(locked)).first()
    if locked.status != ReturnRequest.ReturnStatus.APPROVED or refund is None:
        raise ConflictError(CANCEL_REFUND_MISSING_ERROR)
    return refund


def run_cancel_refund(cancel_request: ReturnRequest, action: str, **options) -> None:
    """Trả lại tiền của đơn đã hủy; tiền về thật rồi yêu cầu mới hoàn tất."""
    order_code = cancel_request.order.order_code

    def on_change(refund: Refund) -> None:
        if refund.status == Refund.RefundStatus.COMPLETED:
            current = ReturnRequest.objects.get(pk=cancel_request.pk)
            current.status = ReturnRequest.ReturnStatus.COMPLETED
            current.resolution_action = refund.method
            current.save(update_fields=["status", "resolution_action", "updated_at"])
            notify(
                cancel_request.user,
                kind="ORDER_CANCEL_REFUNDED",
                title=CANCEL_REQUEST_REFUNDED(order_code),
                body=refund.get_method_display(),
                link=ORDERS_LINK,
            )
        elif refund.status == Refund.RefundStatus.APPROVED and not refund.account_number:
            notify(
                cancel_request.user,
                kind="ORDER_CANCEL_ACCOUNT",
                title=CANCEL_REFUND_ACCOUNT_NEEDED(order_code),
                body=CANCEL_REFUND_ACCOUNT_NEEDED_BODY,
                link=ORDERS_LINK,
            )

    run_refund_action(lambda: _lock_refund(cancel_request), action, on_change=on_change, **options)


@transaction.atomic
def save_cancel_refund_account(
    cancel_request: ReturnRequest, *, bank_name: str, account_number: str, account_holder: str
) -> None:
    """Khách khai tài khoản nhận tiền; sửa được cho tới khi cửa hàng hoàn xong."""
    refund = _lock_refund(cancel_request)
    refund.account_number = clean_account_number(account_number)
    refund.bank_name = bank_name.strip()
    refund.account_holder = " ".join(account_holder.split()).upper()
    refund.save(update_fields=["bank_name", "account_number", "account_holder", "updated_at"])
    notify_admins(
        kind="ORDER_CANCEL_ACCOUNT",
        title=CANCEL_REFUND_ACCOUNT_UPDATED(cancel_request.order.order_code),
        link="/admin/returns",
    )


def notify_cancel_rejected(cancel_request: ReturnRequest, notes: str) -> None:
    notify(
        cancel_request.user,
        kind="ORDER_CANCEL_REJECTED",
        title=CANCEL_REQUEST_REJECTED(cancel_request.order.order_code),
        body=notes,
        link=ORDERS_LINK,
    )
