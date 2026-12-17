# BR-20: nhắc hết hạn trước 14, 7 và 3 ngày.
REMINDER_DAYS = (14, 7, 3)
# BR-21: gửi gia hạn trước ít nhất 3 ngày.
REQUEST_BEFORE_DAYS = 3
EXTENSION_MONTHS = (1, 3, 6, 12)

NOT_ACTIVE_ERROR = "Chỉ gia hạn được hợp đồng đang hiệu lực."
TOO_LATE_ERROR = "Gia hạn phải gửi trước ngày kết thúc ít nhất 3 ngày."
OPEN_EXTENSION_ERROR = "Hợp đồng đã có yêu cầu gia hạn đang xử lý."
MONTHS_ERROR = "Số tháng gia hạn không hợp lệ."
NOT_PENDING_ERROR = "Yêu cầu gia hạn không còn chờ duyệt."
REASON_REQUIRED_ERROR = "Vui lòng ghi lý do từ chối."
NOT_PAYABLE_ERROR = "Yêu cầu gia hạn chưa được duyệt hoặc đã quá hạn thanh toán."

REMINDER_SUBJECT = "Plantify - Hợp đồng {contract} còn {days} ngày"
REMINDER_BODY = (
    "Chào {name},\n\n"
    "Hợp đồng thuê cây {contract} sẽ kết thúc ngày {end_date} (còn {days} ngày).\n"
    "Nếu muốn tiếp tục thuê, vui lòng gửi yêu cầu gia hạn trong mục Thuê cây trước ngày {deadline}. "
    "Không gia hạn thì nhân viên sẽ đến thu hồi cây vào ngày kết thúc.\n\n"
    "Plantify"
)
