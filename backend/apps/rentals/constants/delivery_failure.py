from datetime import timedelta
from decimal import Decimal

from django.db import models

# BR-25: hẹn lại tối đa 2 lần; lần hẹn lại thứ 2 thu phí; lần giao thứ 3 không được thì hủy.
MAX_REDELIVERIES = 2
REDELIVERY_FEE = Decimal("100000")
# Mục 4.7: đã thanh toán, chưa giao cây → hoàn 100% cọc + 90% tiền thuê.
RENT_REFUND_RATE = Decimal("0.9")
# Giao lại trong 2 ngày làm việc kể từ khi hẹn lại.
REDELIVERY_BUSINESS_DAYS = 2
REFUND_PERIOD = timedelta(days=7)


class FailureReason(models.TextChoices):
    CUSTOMER_ABSENT = "CUSTOMER_ABSENT", "Khách vắng mặt"
    UNREACHABLE = "UNREACHABLE", "Không liên lạc được khách"
    CUSTOMER_POSTPONED = "CUSTOMER_POSTPONED", "Khách hẹn ngày khác"
    WRONG_ADDRESS = "WRONG_ADDRESS", "Sai hoặc không tìm thấy địa chỉ"
    OTHER = "OTHER", "Lý do khác"


FAILURE_NOT_ALLOWED_ERROR = "Chỉ báo giao không thành khi vận đơn đang chờ giao hoặc đang giao."
FAILURE_NOTE_REQUIRED_ERROR = "Vui lòng ghi rõ lý do giao không thành."
FAILURE_NOTE = "Giao không thành lần {count}: {reason}"
UNDELIVERABLE_REASON = "Giao không thành {count} lần (khách vắng mặt hoặc không nhận). Đơn được hủy và hoàn tiền theo chính sách."
REFUND_REASON = "Hoàn cọc {deposit:,.0f}đ + 90% tiền thuê {rent:,.0f}đ do không giao được cây (đơn {code})."
REFUND_NOT_PENDING_ERROR = "Đơn này không có khoản hoàn tiền đang chờ xử lý."
REDELIVERY_NOTE = "Giao lại lần {count} - thu phí giao lại {fee:,.0f}đ khi bàn giao"
REDELIVERY_DATE_LATE_ERROR = "Ngày giao lại không được sau {date}."
