from django.db import models


class ConsultationTopic(models.TextChoices):
    BUY = "BUY", "Tư vấn mua cây"
    RENT = "RENT", "Tư vấn thuê cây văn phòng / sự kiện"
    CARE = "CARE", "Chăm sóc & chữa bệnh cây"
    SPACE = "SPACE", "Thiết kế không gian xanh"
    OTHER = "OTHER", "Khác"


class SpaceType(models.TextChoices):
    LIVING_ROOM = "LIVING_ROOM", "Phòng khách"
    BEDROOM = "BEDROOM", "Phòng ngủ"
    OFFICE = "OFFICE", "Văn phòng / Bàn làm việc"
    BALCONY = "BALCONY", "Ban công / Sân vườn"
    OTHER = "OTHER", "Khác"


class LightCondition(models.TextChoices):
    LOW = "LOW", "Ít nắng / Ánh sáng đèn"
    MEDIUM = "MEDIUM", "Nắng nhẹ / Gần cửa sổ"
    HIGH = "HIGH", "Nhiều nắng trực tiếp"


class ConsultationStatus(models.TextChoices):
    PENDING = "PENDING", "Chờ hỗ trợ"
    IN_PROGRESS = "IN_PROGRESS", "Đang tư vấn"
    COMPLETED = "COMPLETED", "Đã hỗ trợ"
    CANCELLED = "CANCELLED", "Đã hủy"


CONSULT_CODE_PREFIX = "TV"
CONSULT_CODE_HEX_LEN = 6

# Anti-spam & Validation
CONSULT_RATE_LIMIT_MAX_REQUESTS = 5
CONSULT_RATE_LIMIT_WINDOW_SECONDS = 3600  # 5 requests / 1 hour
CONSULT_MAX_ACTIVE_PER_PHONE = 2
CONSULT_PHONE_COOLDOWN_MINUTES = 15
CONSULT_MIN_NOTES_LENGTH = 10
CONSULT_MIN_FORM_SECONDS = 2

VN_PHONE_REGEX = r"^(0|\+84)[3|5|7|8|9][0-9]{8}$"

CONSULT_STATUS_TRANSITIONS = {
    ConsultationStatus.PENDING: (
        ConsultationStatus.IN_PROGRESS,
        ConsultationStatus.COMPLETED,
        ConsultationStatus.CANCELLED,
    ),
    ConsultationStatus.IN_PROGRESS: (
        ConsultationStatus.COMPLETED,
        ConsultationStatus.CANCELLED,
    ),
    ConsultationStatus.COMPLETED: (),
    ConsultationStatus.CANCELLED: (),
}

# Error & Message strings
CONSULT_RATE_LIMIT_ERROR = (
    f"Bạn đã gửi quá nhiều yêu cầu tư vấn (tối đa {CONSULT_RATE_LIMIT_MAX_REQUESTS} lần mỗi giờ). "
    "Vui lòng thử lại sau hoặc gọi hotline để được hỗ trợ ngay."
)
CONSULT_PHONE_DUPLICATE_ERROR = (
    "Số điện thoại này đang có yêu cầu tư vấn chờ xử lý. "
    "Nhân viên sẽ sớm liên hệ lại với bạn."
)
CONSULT_PHONE_COOLDOWN_ERROR = (
    "Số điện thoại này vừa gửi yêu cầu tư vấn gần đây. "
    "Vui lòng đợi ít phút trước khi gửi lại."
)
CONSULT_BOT_DETECTED_ERROR = "Yêu cầu không hợp lệ. Vui lòng thử lại."
CONSULT_INVALID_PHONE_ERROR = "Số điện thoại Việt Nam không hợp lệ."
CONSULT_NOTES_TOO_SHORT_ERROR = (
    f"Vui lòng mô tả nhu cầu ít nhất {CONSULT_MIN_NOTES_LENGTH} ký tự để cửa hàng tư vấn chính xác."
)
CONSULT_INVALID_STATUS_TRANSITION_ERROR = "Không thể chuyển sang trạng thái này từ trạng thái hiện tại."
CONSULT_CANCEL_NOT_ALLOWED_ERROR = "Chỉ có thể hủy yêu cầu khi đang ở trạng thái Chờ hỗ trợ."
CONSULT_CANCEL_REASON_REQUIRED_ERROR = "Vui lòng nhập lý do hủy yêu cầu."
