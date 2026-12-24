import logging
from uuid import uuid4

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.orders.constants import SWITCH_COD_NOT_ALLOWED_ERROR
from apps.orders.models import PurchaseOrder
from apps.orders.services.checkout import restore_stock
from apps.payments.models import Transaction
from apps.payments.providers.vnpay import PAYMENT_WINDOW, VNPayProvider, vnpay_amount, vnpay_enabled
from config.exceptions import ConflictError

logger = logging.getLogger("plantify")

# Lần đầu (cọc + kỳ đầu), tiền thuê kỳ gia hạn và phần thiếu khi quyết toán cọc.
RENTAL_TYPES = (
    Transaction.TransactionType.RENTAL_DEPOSIT,
    Transaction.TransactionType.RENTAL_RECURRING,
    Transaction.TransactionType.RENTAL_SETTLEMENT,
    Transaction.TransactionType.RENTAL_INVOICE,
    Transaction.TransactionType.RENTAL_BUYOUT,
)
GATEWAY_FIELDS = ("vnp_ResponseCode", "vnp_TransactionStatus", "vnp_TransactionNo", "vnp_PayDate")
RESUME_UNAVAILABLE_ERROR = "Phiên thanh toán VNPay đã hết hạn hoặc đã được xử lý."


def purchase_payment(order):
    """The payment that speaks for the order: the one that went through, else the latest attempt."""
    payments = [
        payment for payment in order.transactions.all()
        if payment.transaction_type == Transaction.TransactionType.PURCHASE
    ]
    payments.sort(key=lambda payment: payment.transaction_date, reverse=True)
    return next(
        (payment for payment in payments if payment.status == Transaction.TransactionStatus.SUCCESS),
        payments[0] if payments else None,
    )


def purchase_deadline(order):
    """A VNPay order is paid within PAYMENT_WINDOW of being placed, however many attempts it takes."""
    return order.created_at + PAYMENT_WINDOW


def _payment_deadline(payment):
    deadline = payment.transaction_date + PAYMENT_WINDOW
    if payment.transaction_type == Transaction.TransactionType.PURCHASE:
        deadline = min(deadline, purchase_deadline(payment.purchase_order))
    return deadline


def payment_url(payment, ip_address):
    if (
        not vnpay_enabled()
        or not payment
        or payment.payment_method != Transaction.PaymentMethod.VNPAY
        or payment.status != Transaction.TransactionStatus.PENDING
        or _payment_deadline(payment) <= timezone.now()
    ):
        return None
    return VNPayProvider().create_payment_url(
        order_code=payment.transaction_code, amount_vnd=payment.amount,
        return_url=settings.VNPAY_RETURN_URL, ip_address=ip_address, created_at=payment.transaction_date,
        expires_at=_payment_deadline(payment),
    )


def start_purchase_payment(order, ip_address):
    """A new VNPay attempt for an unpaid order: VNPay refuses a reference that was already opened.

    Older attempts stay pending, so one finished in another tab still counts.
    """
    with transaction.atomic():
        order = PurchaseOrder.objects.select_for_update().get(pk=order.pk)
        latest = purchase_payment(order)
        if (
            not vnpay_enabled()
            or latest is None
            or latest.payment_method != Transaction.PaymentMethod.VNPAY
            or latest.status == Transaction.TransactionStatus.SUCCESS
            or order.status != PurchaseOrder.OrderStatus.PENDING
            or purchase_deadline(order) <= timezone.now()
        ):
            raise ConflictError(RESUME_UNAVAILABLE_ERROR)
        payment = Transaction.objects.create(
            user=order.user, purchase_order=order, transaction_code=uuid4().hex.upper(),
            amount=order.total_amount, payment_method=Transaction.PaymentMethod.VNPAY,
        )
    return payment_url(payment, ip_address)


def switch_purchase_order_to_cod(order):
    """Switch an unpaid PENDING VNPay purchase order to Cash-on-Delivery (COD)."""
    now = timezone.now()
    with transaction.atomic():
        order = PurchaseOrder.objects.select_for_update().get(pk=order.pk)
        latest = purchase_payment(order)
        if (
            order.checkout_key is None
            or order.status != PurchaseOrder.OrderStatus.PENDING
            or latest is None
            or latest.payment_method != Transaction.PaymentMethod.VNPAY
            or latest.status == Transaction.TransactionStatus.SUCCESS
            or purchase_deadline(order) <= now
        ):
            raise ConflictError(SWITCH_COD_NOT_ALLOWED_ERROR)

        # Cancel any open VNPay attempts so a late IPN cannot revive them.
        order.transactions.filter(
            transaction_type=Transaction.TransactionType.PURCHASE,
            payment_method=Transaction.PaymentMethod.VNPAY,
            status=Transaction.TransactionStatus.PENDING,
        ).update(status=Transaction.TransactionStatus.CANCELLED, updated_at=now)

        return Transaction.objects.create(
            user=order.user,
            purchase_order=order,
            transaction_code=f"{order.order_code}-COD-{uuid4().hex[:6].upper()}",
            amount=order.total_amount,
            transaction_type=Transaction.TransactionType.PURCHASE,
            payment_method=Transaction.PaymentMethod.CASH,
            status=Transaction.TransactionStatus.PENDING,
        )


def valid_callback(payload):
    return (
        bool(settings.VNPAY_TMN_CODE)
        and payload.get("vnp_TmnCode") == settings.VNPAY_TMN_CODE
        and VNPayProvider().verify_webhook_signature(payload, payload.get("vnp_SecureHash", ""))
    )


@transaction.atomic
def record_vnpay_result(reference, amount, outcome, gateway_data):
    payment = Transaction.objects.filter(
        Q(transaction_type=Transaction.TransactionType.PURCHASE, purchase_order__checkout_key__isnull=False)
        | Q(transaction_type__in=RENTAL_TYPES, rental_contract__isnull=False),
        transaction_code=reference,
        payment_method=Transaction.PaymentMethod.VNPAY,
    ).first()
    if payment is None:
        return "01"
    if amount is not None and str(vnpay_amount(payment.amount)) != amount:
        return "04"
    if payment.transaction_type in RENTAL_TYPES:
        return _record_rental_result(payment, outcome, gateway_data)

    # Fulfillment and payment both lock the order before changing related state.
    order = PurchaseOrder.objects.select_for_update().get(pk=payment.purchase_order_id)
    payment.refresh_from_db(fields=["status"])
    if payment.status != Transaction.TransactionStatus.PENDING:
        return "02"
    if outcome is None:
        return "99"

    _save_outcome(payment, outcome, gateway_data)
    if outcome == Transaction.TransactionStatus.SUCCESS:
        if order.status == PurchaseOrder.OrderStatus.PENDING:
            order.status = PurchaseOrder.OrderStatus.PAID
            order.save(update_fields=["status", "updated_at"])
        else:
            # Tiền về sau khi đơn đã hủy vì quá hạn, hoặc khách trả hai lượt: cần hoàn lại cho khách.
            logger.warning("Purchase order %s was paid while %s", order.order_code, order.status)
    elif purchase_deadline(order) <= timezone.now():
        # Lượt thất bại khi đã hết hạn: không còn lượt nào trả được nữa.
        _cancel_unpaid_purchase(order)
    return "00"


def _save_outcome(payment, outcome, gateway_data):
    payment.status = outcome
    payment.payment_gateway_response = {key: gateway_data[key] for key in GATEWAY_FIELDS if key in gateway_data}
    payment.save(update_fields=["status", "payment_gateway_response", "updated_at"])


def _cancel_unpaid_purchase(order):
    """Called with the order locked: release the plants of a VNPay order nobody paid in time."""
    if order.status != PurchaseOrder.OrderStatus.PENDING:
        return False
    restore_stock(order)
    order.status = PurchaseOrder.OrderStatus.CANCELLED
    order.save(update_fields=["status", "updated_at"])
    return True


def expire_unpaid_purchase_orders():
    """Cancel VNPay orders not paid within PAYMENT_WINDOW of being placed, returning their stock.

    Their pending attempts stay pending: a late confirmation is still recorded, and logged for a refund.
    """
    overdue = (
        PurchaseOrder.objects.filter(
            status=PurchaseOrder.OrderStatus.PENDING,
            checkout_key__isnull=False,
            created_at__lte=timezone.now() - PAYMENT_WINDOW,
            transactions__transaction_type=Transaction.TransactionType.PURCHASE,
            transactions__payment_method=Transaction.PaymentMethod.VNPAY,
        )
        .exclude(transactions__status=Transaction.TransactionStatus.SUCCESS)
        .values_list("pk", flat=True)
        .distinct()
    )
    cancelled = 0
    for order_id in list(overdue):
        with transaction.atomic():
            order = PurchaseOrder.objects.select_for_update().get(pk=order_id)
            if purchase_deadline(order) <= timezone.now() and _cancel_unpaid_purchase(order):
                cancelled += 1
    return cancelled


def _record_rental_result(payment, outcome, gateway_data):
    from apps.rentals.models import RentalOrder
    from apps.rentals.services.extensions import mark_extension_paid
    from apps.rentals.services.first_payment import mark_order_paid
    from apps.rentals.services.buyouts import mark_buyout_paid
    from apps.rentals.services.invoices import mark_invoice_paid
    from apps.rentals.services.returns import mark_settlement_paid

    # Cùng thứ tự khóa với lúc tạo phiên thanh toán: đơn thuê trước, giao dịch sau.
    order = RentalOrder.objects.select_for_update().get(contract__pk=payment.rental_contract_id)
    payment.refresh_from_db(fields=["status"])
    if payment.status != Transaction.TransactionStatus.PENDING:
        return "02"
    if outcome is None:
        return "99"
    _save_outcome(payment, outcome, gateway_data)
    if outcome == Transaction.TransactionStatus.SUCCESS:
        if payment.transaction_type == Transaction.TransactionType.RENTAL_RECURRING:
            mark_extension_paid(order)
        elif payment.transaction_type == Transaction.TransactionType.RENTAL_SETTLEMENT:
            mark_settlement_paid(order)
        elif payment.transaction_type == Transaction.TransactionType.RENTAL_INVOICE:
            mark_invoice_paid(payment)
        elif payment.transaction_type == Transaction.TransactionType.RENTAL_BUYOUT:
            mark_buyout_paid(payment)
        else:
            mark_order_paid(order)
    return "00"


def process_ipn(payload):
    if not valid_callback(payload):
        return "97"
    code = payload.get("vnp_ResponseCode")
    status = payload.get("vnp_TransactionStatus")
    outcome = None
    if code == status == "00":
        outcome = Transaction.TransactionStatus.SUCCESS
    elif code in {"11", "24"} and status in {"01", "02"}:
        outcome = Transaction.TransactionStatus.CANCELLED
    elif status == "02" and code and code not in {"00", "07"}:
        outcome = Transaction.TransactionStatus.FAILED
    return record_vnpay_result(payload.get("vnp_TxnRef", ""), payload.get("vnp_Amount", ""), outcome, payload)
