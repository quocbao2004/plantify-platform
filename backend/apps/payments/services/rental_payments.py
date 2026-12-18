"""VNPay payments of a rental: the first payment, and the rent of an approved extension."""
import secrets

from django.db import transaction
from django.utils import timezone

from apps.payments.models import Transaction
from apps.payments.providers.vnpay import vnpay_enabled
from apps.payments.services.vnpay import payment_url
from apps.rentals.constants.extensions import NOT_PAYABLE_ERROR
from apps.rentals.constants.payments import (
    PAYMENT_DONE_ERROR,
    PAYMENT_EXPIRED_ERROR,
    PAYMENT_NOT_DUE_ERROR,
    VNPAY_UNAVAILABLE_ERROR,
)
from apps.rentals.models import RentalBuyout, RentalContract, RentalInvoice, RentalOrder
from apps.rentals.services.buyouts import payable_buyout
from apps.rentals.services.extensions import payable_extension
from apps.rentals.services.first_payment import first_payment_for
from apps.rentals.services.invoices import payable_invoice
from apps.rentals.services.returns import payable_settlement
from config.exceptions import BusinessRuleError, ConflictError

RENTAL_PAYMENT_PREFIX = "RT"


def _payment_code() -> str:
    return f"{RENTAL_PAYMENT_PREFIX}{timezone.localdate():%Y%m%d}{secrets.token_hex(5).upper()}"


def start_rental_payment(order: RentalOrder, ip_address: str) -> str:
    """A new VNPay payment for each click: VNPay refuses a reference that was already opened.

    Older sessions stay pending until they expire, so a payment finished in another tab still counts.
    """
    if not vnpay_enabled():
        raise BusinessRuleError(VNPAY_UNAVAILABLE_ERROR)
    with transaction.atomic():
        order = RentalOrder.objects.select_for_update().get(pk=order.pk)
        if order.status == RentalOrder.RentalStatus.PAID:
            raise ConflictError(PAYMENT_DONE_ERROR)
        if order.status != RentalOrder.RentalStatus.CONTRACT_SIGNED or not hasattr(order, "contract"):
            raise ConflictError(PAYMENT_NOT_DUE_ERROR)
        if order.payment_deadline and order.payment_deadline <= timezone.now():
            raise ConflictError(PAYMENT_EXPIRED_ERROR)

        payment = Transaction.objects.create(
            user=order.user,
            rental_contract=order.contract,
            transaction_code=_payment_code(),
            amount=first_payment_for(order).total,
            transaction_type=Transaction.TransactionType.RENTAL_DEPOSIT,
            payment_method=Transaction.PaymentMethod.VNPAY,
        )
    return payment_url(payment, ip_address)


def start_extension_payment(contract: RentalContract, ip_address: str) -> str:
    """VNPay link for the rent of an approved extension, payable until the last day of the current term."""
    if not vnpay_enabled():
        raise BusinessRuleError(VNPAY_UNAVAILABLE_ERROR)
    with transaction.atomic():
        # Cùng thứ tự khóa với lúc ghi nhận kết quả: đơn thuê trước, hợp đồng sau.
        order = RentalOrder.objects.select_for_update().get(pk=contract.rental_order_id)
        contract = RentalContract.objects.select_for_update().get(pk=contract.pk)
        extension = payable_extension(contract) if contract.status == RentalContract.ContractStatus.ACTIVE else None
        if extension is None:
            raise ConflictError(NOT_PAYABLE_ERROR)
        payment = Transaction.objects.create(
            user=order.user,
            rental_contract=contract,
            transaction_code=_payment_code(),
            amount=extension.amount,
            transaction_type=Transaction.TransactionType.RENTAL_RECURRING,
            payment_method=Transaction.PaymentMethod.VNPAY,
        )
    return payment_url(payment, ip_address)


def start_settlement_payment(contract: RentalContract, ip_address: str) -> str:
    """VNPay link for what the deposit did not cover at the settlement."""
    if not vnpay_enabled():
        raise BusinessRuleError(VNPAY_UNAVAILABLE_ERROR)
    with transaction.atomic():
        order = RentalOrder.objects.select_for_update().get(pk=contract.rental_order_id)
        contract = RentalContract.objects.select_for_update().get(pk=contract.pk)
        settlement = payable_settlement(contract)
        payment = Transaction.objects.create(
            user=order.user,
            rental_contract=contract,
            transaction_code=_payment_code(),
            amount=settlement.amount_due,
            transaction_type=Transaction.TransactionType.RENTAL_SETTLEMENT,
            payment_method=Transaction.PaymentMethod.VNPAY,
        )
    return payment_url(payment, ip_address)


def start_invoice_payment(invoice: RentalInvoice, ip_address: str) -> str:
    """VNPay link for an issued monthly invoice, also after its due date until the deposit is settled."""
    if not vnpay_enabled():
        raise BusinessRuleError(VNPAY_UNAVAILABLE_ERROR)
    with transaction.atomic():
        order = RentalOrder.objects.select_for_update().get(pk=invoice.contract.rental_order_id)
        invoice = payable_invoice(RentalInvoice.objects.select_for_update(of=("self",)).select_related("contract").get(pk=invoice.pk))
        payment = Transaction.objects.create(
            user=order.user,
            rental_contract=invoice.contract,
            rental_invoice=invoice,
            transaction_code=_payment_code(),
            amount=invoice.amount,
            transaction_type=Transaction.TransactionType.RENTAL_INVOICE,
            payment_method=Transaction.PaymentMethod.VNPAY,
        )
    return payment_url(payment, ip_address)


def start_buyout_payment(buyout: RentalBuyout, ip_address: str) -> str:
    """VNPay link for plants the customer chose to buy and pay for now (BR-22)."""
    if not vnpay_enabled():
        raise BusinessRuleError(VNPAY_UNAVAILABLE_ERROR)
    with transaction.atomic():
        order = RentalOrder.objects.select_for_update().get(pk=buyout.contract.rental_order_id)
        buyout = payable_buyout(
            RentalBuyout.objects.select_for_update(of=("self",)).select_related("contract").get(pk=buyout.pk)
        )
        payment = Transaction.objects.create(
            user=order.user,
            rental_contract=buyout.contract,
            rental_buyout=buyout,
            transaction_code=_payment_code(),
            amount=buyout.amount,
            transaction_type=Transaction.TransactionType.RENTAL_BUYOUT,
            payment_method=Transaction.PaymentMethod.VNPAY,
        )
    return payment_url(payment, ip_address)
