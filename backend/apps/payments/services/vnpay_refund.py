"""VNPay refund API (vnp_Command=refund): send money back to the card or account of a paid transaction."""
import hmac
import json
from dataclasses import dataclass
from decimal import Decimal
from socket import gaierror
from urllib.error import URLError
from urllib.request import Request, urlopen
from uuid import uuid4

from django.conf import settings
from django.utils import timezone

from apps.payments.models import Transaction
from apps.payments.providers.vnpay import sign_vnpay, vnpay_amount, vnpay_date

FULL_REFUND = "02"
PARTIAL_REFUND = "03"

# Thứ tự các trường nối bằng "|" để ký, theo tài liệu "Truy vấn và hoàn tiền" của VNPay.
REQUEST_FIELDS = (
    "vnp_RequestId", "vnp_Version", "vnp_Command", "vnp_TmnCode", "vnp_TransactionType", "vnp_TxnRef",
    "vnp_Amount", "vnp_TransactionNo", "vnp_TransactionDate", "vnp_CreateBy", "vnp_CreateDate",
    "vnp_IpAddr", "vnp_OrderInfo",
)
RESPONSE_FIELDS = (
    "vnp_ResponseId", "vnp_Command", "vnp_ResponseCode", "vnp_Message", "vnp_TmnCode", "vnp_TxnRef",
    "vnp_Amount", "vnp_BankCode", "vnp_PayDate", "vnp_TransactionNo", "vnp_TransactionType",
    "vnp_TransactionStatus", "vnp_OrderInfo",
)
KEPT_FIELDS = ("vnp_ResponseCode", "vnp_Message", "vnp_TransactionNo", "vnp_TransactionStatus", "vnp_PayDate")


class VNPayRefundUnavailable(Exception):
    """VNPay could not be reached or answered something that cannot be trusted.

    maybe_received is False only when the request certainly never left for VNPay.
    """

    def __init__(self, message: str, *, maybe_received: bool = True):
        super().__init__(message)
        self.maybe_received = maybe_received


@dataclass
class RefundResult:
    ok: bool
    code: str
    message: str
    data: dict


def build_refund_request(payment: Transaction, amount: Decimal, *, created_by: str, ip_address: str) -> dict:
    payload = {
        "vnp_RequestId": uuid4().hex,
        "vnp_Version": "2.1.0",
        "vnp_Command": "refund",
        "vnp_TmnCode": settings.VNPAY_TMN_CODE,
        "vnp_TransactionType": FULL_REFUND if amount >= payment.amount else PARTIAL_REFUND,
        "vnp_TxnRef": payment.transaction_code,
        "vnp_Amount": str(vnpay_amount(amount)),
        "vnp_TransactionNo": str((payment.payment_gateway_response or {}).get("vnp_TransactionNo", "")),
        # Ngày tạo phiên thanh toán gốc, giống lúc gửi sang VNPay.
        "vnp_TransactionDate": vnpay_date(payment.transaction_date),
        "vnp_CreateBy": created_by[:245] or "plantify",
        "vnp_CreateDate": vnpay_date(timezone.now()),
        "vnp_IpAddr": ip_address or "127.0.0.1",
        "vnp_OrderInfo": f"Hoan tien giao dich {payment.transaction_code}",
    }
    payload["vnp_SecureHash"] = sign_vnpay("|".join(payload[field] for field in REQUEST_FIELDS))
    return payload


def _signed_response(data: dict) -> bool:
    signature = data.get("vnp_SecureHash", "")
    signed = "|".join(str(data[field]) if data.get(field) is not None else "" for field in RESPONSE_FIELDS)
    return isinstance(signature, str) and signature.isascii() and hmac.compare_digest(
        sign_vnpay(signed), signature.lower()
    )


def read_refund_response(payment: Transaction, data) -> RefundResult:
    if not isinstance(data, dict):
        raise VNPayRefundUnavailable("not a JSON object")
    code = str(data.get("vnp_ResponseCode", ""))
    kept = {key: data[key] for key in KEPT_FIELDS if key in data}
    message = str(data.get("vnp_Message", ""))
    if not _signed_response(data):
        # VNPay trả lỗi không kèm chữ ký: báo lỗi được, nhưng không bao giờ coi là đã hoàn.
        if code and code != "00":
            return RefundResult(ok=False, code=code, message=message, data=kept)
        raise VNPayRefundUnavailable("unsigned response")
    if data.get("vnp_TxnRef") != payment.transaction_code:
        raise VNPayRefundUnavailable("response for another transaction")
    return RefundResult(ok=code == "00", code=code, message=message, data=kept)


def request_vnpay_refund(payment: Transaction, amount: Decimal, *, created_by: str, ip_address: str) -> RefundResult:
    payload = build_refund_request(payment, amount, created_by=created_by, ip_address=ip_address)
    request = Request(
        settings.VNPAY_QUERY_URL,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    try:
        with urlopen(request, timeout=15) as response:
            data = json.loads(response.read(65537))
    except (OSError, ValueError) as error:
        never_sent = isinstance(error, URLError) and isinstance(error.reason, (gaierror, ConnectionRefusedError))
        raise VNPayRefundUnavailable(str(error), maybe_received=not never_sent) from error
    return read_refund_response(payment, data)
