from decimal import Decimal

# Mục 4.6: tỷ lệ bồi thường theo giá bán khi lỗi do khách.
COMPENSATION_RATE = {"MINOR": Decimal("0.2"), "MAJOR": Decimal("0.5"), "LOST": Decimal("1")}
# Nặng hoặc chết/mất thì đổi cây; nhẹ thì xử lý tại chỗ.
REPLACE_SEVERITIES = ("MAJOR", "LOST")
COMPLAINT_DAYS = 3
REPLACE_WITHIN_WORKDAYS = 3
WAREHOUSE_LOCATION = "Kho trung tâm"

REPORT_NOT_PENDING_ERROR = "Biên bản này đã được đánh giá."
REPLACEMENT_REQUIRED_ERROR = "Cây hư hại nặng hoặc chết/mất cần chọn cây thay thế và ngày giao."
REPLACEMENT_NOT_NEEDED_ERROR = "Chỉ đổi cây miễn phí khi cây hư nặng hoặc chết do tự nhiên; hư nhẹ hoặc do khách thì không đổi cây."
RETURN_NO_REPLACEMENT_ERROR = "Cây hư lúc thu hồi chỉ tính bồi thường, không đổi cây."
REPLACEMENT_INVALID_ERROR = "Cây thay thế phải cùng loại, cùng kích thước, đang rảnh và khỏe."
REPLACEMENT_DATE_ERROR = "Ngày giao cây thay thế phải trong {days} ngày làm việc tới."
NOT_REPLACEMENT_SHIPMENT_ERROR = "Vận đơn này không phải đổi cây."
REPLACEMENT_NOT_READY_ERROR = "Vận đơn đổi cây chưa ở bước giao."
USE_REPLACEMENT_ERROR = "Vận đơn đổi cây cần hoàn tất bằng nút Hoàn tất đổi cây."
PHOTO_REQUIRED_ERROR = "Cần chụp ảnh cây mới tại vị trí đặt."
COMPLAINT_CLOSED_ERROR = "Khoản bồi thường này không còn nhận khiếu nại."
COMPLAINT_REQUIRED_ERROR = "Vui lòng ghi rõ lý do khiếu nại."
NO_COMPLAINT_ERROR = "Khoản bồi thường này không có khiếu nại đang chờ xử lý."

REPLACEMENT_NOTES = "Đổi cây {old} -> {new} theo biên bản hư hỏng."
ASSESSMENT_REQUIRED_ERROR = "Chọn nguyên nhân và mức độ hư hại."
REJECT_REASON_REQUIRED_ERROR = "Ghi lý do không duyệt đổi cây."
REJECTED_NOTE = "Không duyệt đổi cây: {reason}"
