from datetime import time

# BR-24: nhân viên làm việc với khách trong khung 08:00–17:30.
WORK_START = time(8, 0)
WORK_END = time(17, 30)

# Tên việc trong thông báo gửi khách.
CUSTOMER_JOB_NAMES = {
    "PURCHASE": "giao cây",
    "DELIVERY": "giao cây",
    "RETURN": "thu hồi cây",
    "REPLACEMENT": "đổi cây",
    "CARE": "chăm sóc cây",
}

JOB_STARTED_ERROR = "Việc này đã bắt đầu hoặc đã kết thúc nên không đổi được nữa. Vui lòng tải lại lịch."
STAFF_NOT_WORKING_ERROR = "Nhân viên này đang tạm ngừng nhận việc. Vui lòng chọn người khác."
JOB_DATE_PAST_ERROR = "Ngày hẹn không được trước hôm nay."
JOB_TIME_ERROR = "Giờ hẹn phải trong khung 08:00 – 17:30."
CARE_SUNDAY_ERROR = "Không hỗ trợ lịch chăm sóc vào Chủ nhật."
CARE_AFTER_END_ERROR = "Lượt chăm sóc phải trước khi hợp đồng kết thúc ({date})."
