"""The first payment of a signed rental: deposit, first rent and delivery (BR-09, BR-10)."""
import logging
from dataclasses import dataclass
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from apps.orders.constants.shipping import extract_hcmc_district_from_address
from apps.payments.models import Transaction
from apps.payments.providers.vnpay import PAYMENT_WINDOW
from apps.rentals.constants.orders import PaymentPlan
from apps.rentals.constants.payments import (
    PAYMENT_DONE_ERROR,
    PAYMENT_EXPIRED_ERROR,
    PAYMENT_EXPIRED_REASON,
    PAYMENT_NOT_DUE_ERROR,
)
from apps.rentals.models import RentalContract, RentalOrder
from apps.rentals.services.care_scheduler import cancel_future_maintenance_tasks
from apps.rentals.services.rental_requests import delivery_fee_for, discount_rate_for, to_dong
from apps.rentals.utils.rental_periods import split_rental_term
from config.exceptions import ConflictError

logger = logging.getLogger("plantify")

RentalStatus = RentalOrder.RentalStatus


@dataclass
class FirstPayment:
    deposit: Decimal
    rent: Decimal
    delivery_fee: Decimal

    @property
    def total(self) -> Decimal:
        return self.deposit + self.rent + self.delivery_fee


def _agreed_total(contract: RentalContract) -> Decimal | None:
    """Số tiền khách đã trả, hoặc đã hẹn trả tiền mặt khi nhận cây; None nếu khách chưa chọn cách trả."""
    payments = [
        payment
        for payment in contract.transactions.all()
        if payment.transaction_type == Transaction.TransactionType.RENTAL_DEPOSIT
    ]
    for payment in payments:
        if payment.status == Transaction.TransactionStatus.SUCCESS:
            return payment.amount
    for payment in payments:
        if (
            payment.status == Transaction.TransactionStatus.PENDING
            and payment.payment_method == Transaction.PaymentMethod.CASH
        ):
            return payment.amount
    return None


def first_payment_for(order: RentalOrder) -> FirstPayment:
    """Amounts of the signed contract, at the prices locked when the order was sent (BR-05)."""
    contract = order.contract
    lines = list(order.details.all())
    monthly = sum((line.rental_price * line.quantity for line in lines), Decimal("0"))
    months, _days = split_rental_term(contract.start_date, contract.end_date)
    rent = contract.total_value
    if order.payment_plan == PaymentPlan.MONTHLY and months > 0:
        # Kỳ 1 tính giống báo giá lúc đặt: làm tròn từng dòng sau khi giảm giá.
        rate = discount_rate_for(months, PaymentPlan.MONTHLY)
        rent = sum(to_dong(line.rental_price * line.quantity * (1 - rate)) for line in lines)
    agreed = _agreed_total(contract)
    if agreed is not None and agreed >= contract.deposit_amount + rent:
        # Khách đã chốt số tiền: bảng phí giao có đổi về sau cũng không làm đơn lệch với vận đơn và giao dịch.
        return FirstPayment(contract.deposit_amount, rent, agreed - contract.deposit_amount - rent)
    district = extract_hcmc_district_from_address(order.delivery_address)
    return FirstPayment(contract.deposit_amount, rent, delivery_fee_for(monthly, district))


def open_payment_filter(now=None) -> dict:
    """A VNPay session the customer may still complete."""
    return {
        "status": Transaction.TransactionStatus.PENDING,
        "payment_method": Transaction.PaymentMethod.VNPAY,
        "transaction_date__gt": (now or timezone.now()) - PAYMENT_WINDOW,
    }


def mark_order_paid(order: RentalOrder) -> None:
    """Called with the order locked, once VNPay confirms the money."""
    if order.status != RentalStatus.CONTRACT_SIGNED:
        # Tiền về sau khi đơn đã hủy, hoặc khách trả hai lượt: cần hoàn lại cho khách.
        logger.warning("Rental order %s was paid while %s", order.order_code, order.status)
        return
    order.status = RentalStatus.PAID
    order.save(update_fields=["status", "updated_at"])


def pending_cod(contract: RentalContract | None) -> Transaction | None:
    """Lần trả đầu khách hẹn trả tiền mặt khi nhận cây, chưa thu."""
    if contract is None:
        return None
    return contract.transactions.filter(
        transaction_type=Transaction.TransactionType.RENTAL_DEPOSIT,
        payment_method=Transaction.PaymentMethod.CASH,
        status=Transaction.TransactionStatus.PENDING,
    ).first()


def choose_cod(order: RentalOrder) -> RentalOrder:
    """Khách chọn trả lần đầu bằng tiền mặt lúc nhận cây: đơn đi tiếp sang chuẩn bị cây như đã trả."""
    from apps.payments.services.rental_payments import _payment_code

    with transaction.atomic():
        order = RentalOrder.objects.select_for_update().get(pk=order.pk)
        if order.status == RentalStatus.PAID:
            raise ConflictError(PAYMENT_DONE_ERROR)
        if order.status != RentalStatus.CONTRACT_SIGNED or not hasattr(order, "contract"):
            raise ConflictError(PAYMENT_NOT_DUE_ERROR)
        if order.contract.transactions.filter(
            transaction_type=Transaction.TransactionType.RENTAL_DEPOSIT,
            status=Transaction.TransactionStatus.SUCCESS,
        ).exists():
            raise ConflictError(PAYMENT_DONE_ERROR)
        if order.payment_deadline and order.payment_deadline <= timezone.now():
            raise ConflictError(PAYMENT_EXPIRED_ERROR)
        # Cancel any open VNPay deposit attempts before switching to COD.
        order.contract.transactions.filter(
            transaction_type=Transaction.TransactionType.RENTAL_DEPOSIT,
            payment_method=Transaction.PaymentMethod.VNPAY,
            status=Transaction.TransactionStatus.PENDING,
        ).update(status=Transaction.TransactionStatus.CANCELLED, updated_at=timezone.now())
        Transaction.objects.create(
            user=order.user,
            rental_contract=order.contract,
            transaction_code=_payment_code(),
            amount=first_payment_for(order).total,
            transaction_type=Transaction.TransactionType.RENTAL_DEPOSIT,
            payment_method=Transaction.PaymentMethod.CASH,
        )
        order.status = RentalStatus.PAID
        order.save(update_fields=["status", "updated_at"])
    return order


def collect_cod(contract: RentalContract) -> None:
    """Nhân viên giao cây đã thu tiền mặt lúc bàn giao (gọi khi đã khóa đơn)."""
    payment = pending_cod(contract)
    if payment is None:
        return
    payment.status = Transaction.TransactionStatus.SUCCESS
    payment.transaction_date = timezone.now()
    payment.save(update_fields=["status", "transaction_date", "updated_at"])


def cancel_cod(contract: RentalContract) -> None:
    """Đơn bị hủy trước khi giao được: khoản hẹn trả tiền mặt không còn."""
    payment = pending_cod(contract)
    if payment is not None:
        payment.status = Transaction.TransactionStatus.CANCELLED
        payment.save(update_fields=["status", "updated_at"])


def expire_unpaid_orders() -> int:
    """Cancel signed orders not paid in 48 hours, releasing their plants (BR-10)."""
    now = timezone.now()
    overdue = (
        RentalOrder.objects.filter(status=RentalStatus.CONTRACT_SIGNED, payment_deadline__lte=now)
        # Khách đang ở trang VNPay thì đợi phiên đó kết thúc.
        .exclude(contract__transactions__in=Transaction.objects.filter(**open_payment_filter(now)))
        .values_list("pk", flat=True)
    )
    cancelled = 0
    for order_id in list(overdue):
        with transaction.atomic():
            contract = RentalContract.objects.select_for_update().filter(rental_order_id=order_id).first()
            order = RentalOrder.objects.select_for_update().get(pk=order_id)
            if order.status != RentalStatus.CONTRACT_SIGNED or order.payment_deadline > timezone.now():
                continue
            if contract:
                contract.status = RentalContract.ContractStatus.TERMINATED
                contract.save(update_fields=["status", "updated_at"])
                cancel_future_maintenance_tasks(contract)
            order.status = RentalStatus.CANCELLED
            order.cancel_reason = PAYMENT_EXPIRED_REASON
            order.save(update_fields=["status", "cancel_reason", "updated_at"])
        cancelled += 1
    return cancelled
