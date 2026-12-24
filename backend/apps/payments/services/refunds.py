"""Hoàn tiền cho khách, dùng chung cho hủy đơn mua và hoàn cọc thuê cây.

VNPay nhận lệnh chưa phải là đã hoàn: khoản hoàn ở trạng thái PROCESSING cho tới khi VNPay báo xong,
hoặc admin đối chiếu trên trang quản lý VNPay. Bên gọi chỉ dùng run_refund_action.
"""
import logging
from collections.abc import Callable

from django.db import transaction
from django.utils import timezone

from apps.payments.constants.refunds import (
    NOT_PAID_BY_VNPAY_ERROR,
    NOTE_ALREADY_SENT,
    NOTE_MARKED_FAILED,
    NOTE_NOT_SHOWN,
    NOTE_PROCESSING,
    NOTE_REJECTED,
    NOTE_SENT_TO_BANK,
    NOTE_UNCLEAR,
    NOTE_UNKNOWN,
    RECEIPT_REQUIRED_ERROR,
    REFUND_ACCOUNT_NUMBER_ERROR,
    REFUND_NOT_OPEN_ERROR,
    REFUND_NOT_PROCESSING_ERROR,
    REFUND_REFERENCE_REQUIRED_ERROR,
    VNPAY_CHECK_UNREACHABLE_ERROR,
    VNPAY_REFUND_FAILED_ERROR,
    VNPAY_REFUND_MESSAGES,
    VNPAY_REFUND_UNREACHABLE_ERROR,
    VNPAY_UNAVAILABLE_ERROR,
)
from apps.payments.models import Refund, Transaction
from apps.payments.providers.vnpay import vnpay_amount, vnpay_enabled
from apps.payments.services.vnpay_reconciliation import is_trusted_answer, query_vnpay
from apps.payments.services.vnpay_refund import (
    FULL_REFUND,
    KEPT_FIELDS,
    PARTIAL_REFUND,
    VNPayRefundUnavailable,
    request_vnpay_refund,
)
from config.exceptions import BusinessRuleError, ConflictError

logger = logging.getLogger("plantify")

Status = Refund.RefundStatus
# Chưa có lệnh hoàn nào đang chạy: gửi VNPay hoặc chuyển khoản được.
OPEN_STATUSES = (Status.PENDING, Status.APPROVED)
ALREADY_SENT_CODE = "94"
# vnp_TransactionStatus theo tài liệu "Truy vấn và hoàn tiền" của VNPay.
STATE_DONE = "00"
STATE_ERROR = "02"
STATE_SENT_TO_BANK = "06"
STATE_REJECTED = "09"


def _save(refund: Refund, *fields: str) -> None:
    refund.save(update_fields=[*fields, "updated_at"])


def _require_open(refund: Refund) -> None:
    if refund.status not in OPEN_STATUSES:
        raise ConflictError(REFUND_NOT_OPEN_ERROR)


def _require_processing(refund: Refund) -> None:
    if refund.status != Status.PROCESSING:
        raise ConflictError(REFUND_NOT_PROCESSING_ERROR)


def _finish(refund: Refund, *, user, method: str, notes: str = "", receipt: str = "") -> None:
    refund.status = Status.COMPLETED
    refund.method = method
    refund.processed_by = user
    refund.processed_at = timezone.now()
    refund.notes = notes.strip()
    refund.receipt_image = receipt
    _save(refund, "status", "method", "processed_by", "processed_at", "notes", "receipt_image", "gateway_response")


def _mark_processing(refund: Refund, *, user, note: str, data: dict | None = None) -> None:
    refund.status = Status.PROCESSING
    refund.method = Refund.RefundMethod.VNPAY
    refund.processed_by = user
    refund.gateway_response = {**(data or {}), "note": note}
    _save(refund, "status", "method", "processed_by", "gateway_response")


def _reopen(refund: Refund, *, note: str, data: dict | None = None) -> None:
    refund.status = Status.APPROVED
    refund.method = ""
    refund.gateway_response = {**(data or {}), "note": note}
    _save(refund, "status", "method", "gateway_response")


def _apply_state(refund: Refund, state: str, data: dict, *, user) -> None:
    """Ghi kết quả VNPay báo cho chính giao dịch hoàn."""
    if state == STATE_DONE:
        refund.gateway_response = data
        _finish(refund, user=user, method=Refund.RefundMethod.VNPAY)
    elif state in (STATE_REJECTED, STATE_ERROR):
        _reopen(refund, note=NOTE_REJECTED, data=data)
    else:
        note = NOTE_SENT_TO_BANK if state == STATE_SENT_TO_BANK else NOTE_PROCESSING
        _mark_processing(refund, user=user, note=note, data=data)


def _vnpay_blocker(refund: Refund) -> str:
    """Lý do không gửi được lệnh hoàn VNPay cho khoản này, trống nếu gửi được."""
    if not vnpay_enabled():
        return VNPAY_UNAVAILABLE_ERROR
    payment = refund.transaction
    if (
        payment.payment_method != Transaction.PaymentMethod.VNPAY
        or payment.status != Transaction.TransactionStatus.SUCCESS
    ):
        return NOT_PAID_BY_VNPAY_ERROR
    return ""


def _send_to_vnpay(refund: Refund, *, user, ip_address: str) -> str:
    """Gửi lệnh hoàn, trả về lý do nếu VNPay chắc chắn không nhận.

    Không rõ VNPay đã nhận chưa thì giữ PROCESSING để không hoàn hai lần.
    """
    try:
        result = request_vnpay_refund(
            refund.transaction, refund.amount,
            created_by=getattr(user, "email", "") or "plantify", ip_address=ip_address,
        )
    except VNPayRefundUnavailable as error:
        logger.warning("VNPay refund unreachable for %s", refund.refund_code, exc_info=True)
        if error.maybe_received:
            return ""
        _reopen(refund, note=VNPAY_REFUND_UNREACHABLE_ERROR)
        return VNPAY_REFUND_UNREACHABLE_ERROR
    if result.ok:
        state = str(result.data.get("vnp_TransactionStatus", ""))
        if state in (STATE_REJECTED, STATE_ERROR):
            _reopen(refund, note=NOTE_REJECTED, data=result.data)
            return NOTE_REJECTED
        # Nhận lệnh chưa phải là đã hoàn: luôn phải hỏi lại mới ghi hoàn tất.
        note = NOTE_SENT_TO_BANK if state == STATE_SENT_TO_BANK else NOTE_PROCESSING
        _mark_processing(refund, user=user, note=note, data=result.data)
    elif result.code == ALREADY_SENT_CODE:
        _mark_processing(refund, user=user, note=NOTE_ALREADY_SENT, data=result.data)
    elif result.code in VNPAY_REFUND_MESSAGES:
        error = VNPAY_REFUND_FAILED_ERROR.format(code=result.code, message=VNPAY_REFUND_MESSAGES[result.code])
        _reopen(refund, note=error, data=result.data)
        return error
    else:
        # Mã 99 và mã lạ không nói rõ lệnh hoàn có được nhận hay không.
        note = NOTE_UNCLEAR.format(code=result.code, message=result.message)
        _mark_processing(refund, user=user, note=note, data=result.data)
    return ""


def check_with_vnpay(refund: Refund, *, user, ip_address: str) -> None:
    """Hỏi lại VNPay. Chỉ tin câu trả lời nói về giao dịch hoàn, đúng số tiền."""
    _require_processing(refund)
    blocker = _vnpay_blocker(refund)
    if blocker:
        raise BusinessRuleError(blocker)
    payment = refund.transaction
    try:
        data = query_vnpay(payment, ip_address)
    except (OSError, ValueError) as error:
        raise BusinessRuleError(VNPAY_CHECK_UNREACHABLE_ERROR) from error
    if not is_trusted_answer(payment, data) or data.get("vnp_ResponseCode") != "00":
        raise BusinessRuleError(VNPAY_CHECK_UNREACHABLE_ERROR)
    is_this_refund = (
        data.get("vnp_TransactionType") in (FULL_REFUND, PARTIAL_REFUND)
        and str(data.get("vnp_Amount", "")) == str(vnpay_amount(refund.amount))
    )
    kept = {key: data[key] for key in KEPT_FIELDS if key in data}
    if is_this_refund:
        _apply_state(refund, str(data.get("vnp_TransactionStatus", "")), kept, user=user)
    else:
        # VNPay trả về giao dịch thanh toán gốc: chưa nói gì về lệnh hoàn.
        _mark_processing(refund, user=user, note=NOTE_NOT_SHOWN, data=kept)


def confirm_by_hand(refund: Refund, *, user, notes: str) -> None:
    """Admin đã thấy giao dịch hoàn thành công trên trang quản lý VNPay."""
    _require_processing(refund)
    if not notes.strip():
        raise BusinessRuleError(REFUND_REFERENCE_REQUIRED_ERROR)
    _finish(refund, user=user, method=Refund.RefundMethod.VNPAY, notes=notes)


def mark_failed(refund: Refund) -> None:
    """Admin đã đối chiếu là VNPay không hoàn: mở lại để hoàn bằng cách khác."""
    _require_processing(refund)
    _reopen(refund, note=NOTE_MARKED_FAILED)


def transfer_by_hand(refund: Refund, *, user, receipt_image: str, notes: str = "") -> None:
    """Chuyển khoản tay, bắt buộc có biên lai. Lệnh VNPay còn đang xử lý thì chưa được chuyển."""
    receipt = (receipt_image or "").strip()
    if not receipt:
        raise BusinessRuleError(RECEIPT_REQUIRED_ERROR)
    _require_open(refund)
    _finish(refund, user=user, method=Refund.RefundMethod.BANK_TRANSFER, notes=notes, receipt=receipt)


ACTIONS = ("vnpay", "check", "confirm", "failed", "manual")


def run_refund_action(
    lock: Callable[[], Refund],
    action: str,
    *,
    user,
    on_change: Callable[[Refund], None],
    ip_address: str = "",
    receipt_image: str = "",
    notes: str = "",
) -> None:
    """Chạy một bước hoàn tiền. `lock` khóa và trả về Refund, `on_change` cập nhật đơn hoặc hợp đồng theo nó.

    Gửi VNPay chạy hai transaction: ghi PROCESSING xong mới gọi, để mất kết nối giữa chừng vẫn còn dấu vết.
    """
    if action == "vnpay":
        with transaction.atomic():
            refund = lock()
            _require_open(refund)
            error = _vnpay_blocker(refund)
            if error:
                _reopen(refund, note=error)
                on_change(refund)
            else:
                _mark_processing(refund, user=user, note=NOTE_UNKNOWN)
        if not error:
            with transaction.atomic():
                refund = lock()
                _require_processing(refund)
                error = _send_to_vnpay(refund, user=user, ip_address=ip_address)
                on_change(refund)
        if error:
            # Ném sau khi đã lưu, để lý do thất bại còn lại trên khoản hoàn.
            raise BusinessRuleError(error)
        return
    with transaction.atomic():
        refund = lock()
        if action == "check":
            check_with_vnpay(refund, user=user, ip_address=ip_address)
        elif action == "confirm":
            confirm_by_hand(refund, user=user, notes=notes)
        elif action == "failed":
            mark_failed(refund)
        elif action == "manual":
            transfer_by_hand(refund, user=user, receipt_image=receipt_image, notes=notes)
        else:
            raise ValueError(action)
        on_change(refund)


def clean_account_number(value: str) -> str:
    number = "".join(value.split())
    if not (number.isascii() and number.isdigit()) or not 6 <= len(number) <= 20:
        raise BusinessRuleError(REFUND_ACCOUNT_NUMBER_ERROR)
    return number


def refund_note(refund: Refund) -> str:
    """Câu giải thích tình trạng gần nhất, trống khi đã hoàn xong."""
    return "" if refund.status == Status.COMPLETED else (refund.gateway_response or {}).get("note", "")
