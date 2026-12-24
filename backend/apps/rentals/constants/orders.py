from decimal import Decimal

from django.db import models


class PaymentPlan(models.TextChoices):
    PREPAID = "PREPAID", "Trả trước toàn bộ"
    MONTHLY = "MONTHLY", "Trả theo tháng"


class CustomerType(models.TextChoices):
    PERSON = "PERSON", "Cá nhân"
    COMPANY = "COMPANY", "Công ty"


ORDER_CODE_PREFIX = "RO"
ORDER_CODE_MAX_ATTEMPTS = 5

# BR-01, BR-02: khách chọn ngày bắt đầu và kết thúc, tính cả hai ngày này.
MIN_RENTAL_DAYS = 7
MAX_RENTAL_MONTHS = 36

# BR-04: ngày lẻ ngoài các tháng tròn tính theo giá tháng chia 30.
BILLING_DAYS_PER_MONTH = 30

# Ưu đãi theo số tháng tròn và hình thức trả tiền; thời hạn ở giữa hưởng mốc cao nhất đã đạt.
RENTAL_DISCOUNTS = {
    0: {PaymentPlan.PREPAID: Decimal("0"), PaymentPlan.MONTHLY: Decimal("0")},
    3: {PaymentPlan.PREPAID: Decimal("0.05"), PaymentPlan.MONTHLY: Decimal("0.025")},
    6: {PaymentPlan.PREPAID: Decimal("0.10"), PaymentPlan.MONTHLY: Decimal("0.05")},
    12: {PaymentPlan.PREPAID: Decimal("0.15"), PaymentPlan.MONTHLY: Decimal("0.075")},
}

# Cọc mỗi cây = mức cao hơn giữa 1 tháng thuê và 30% giá bán (mục 4.1).
DEPOSIT_SALE_PRICE_RATE = Decimal("0.30")

# BR-23: phí giao tính theo quận (orders.constants.shipping), miễn phí từ mức này.
FREE_DELIVERY_MONTHLY_AMOUNT = Decimal("1000000")

# BR-03
MIN_LEAD_DAYS = 2
MAX_LEAD_DAYS = 90

# Bước 2: đơn của công ty hoặc từ 10 cây cần khảo sát tại chỗ trước khi duyệt.
SURVEY_MIN_PLANTS = 10

MAX_RENTAL_LINES = 20
MAX_LINE_QUANTITY = 99
MAX_ORDER_AMOUNT = Decimal("1000000000000")

PLANT_NOT_RENTABLE_ERROR = "Cây này hiện không cho thuê. Vui lòng chọn cây khác."
PLANT_NOT_ENOUGH_ERROR = "{name} chỉ còn {available} cây cho thuê."
PLANT_OUT_OF_STOCK_ERROR = "{name} hiện đã hết cây cho thuê."
DUPLICATE_PLANT_ERROR = "Mỗi kích cỡ cây chỉ được chọn một lần."
ORDER_AMOUNT_ERROR = "Tổng tiền vượt quá giới hạn cho một đơn thuê."
START_DATE_TOO_EARLY_ERROR = "Ngày bắt đầu sớm nhất là {date}."
START_DATE_TOO_LATE_ERROR = "Ngày bắt đầu muộn nhất là {date}."
END_DATE_TOO_EARLY_ERROR = "Thuê tối thiểu {days} ngày. Ngày kết thúc sớm nhất là {date}."
END_DATE_TOO_LATE_ERROR = "Thuê tối đa {months} tháng. Ngày kết thúc muộn nhất là {date}."
CITIZEN_ID_ERROR = "Số CCCD không hợp lệ. Vui lòng nhập đúng 12 số in trên thẻ."
TAX_CODE_ERROR = "Mã số thuế gồm 10 hoặc 13 chữ số."
REPRESENTATIVE_REQUIRED_ERROR = "Vui lòng nhập người đại diện của công ty."
PRICE_CHANGED_ERROR = "Giá thuê vừa thay đổi. Vui lòng xem lại hợp đồng trước khi gửi."
NO_DEFAULT_TEMPLATE_ERROR = "Cửa hàng chưa sẵn sàng nhận đơn thuê trực tuyến. Vui lòng liên hệ cửa hàng."
ORDER_CODE_ERROR = "Không tạo được mã đơn thuê. Vui lòng thử lại."
CANCEL_NOT_ALLOWED_ERROR = "Chỉ hủy được đơn thuê khi hợp đồng chưa ký."
APPROVE_NOT_PENDING_ERROR = "Chỉ duyệt được đơn đang chờ xác nhận."
APPROVE_START_DATE_PASSED_ERROR = (
    "Ngày bắt đầu thuê đã qua. Hãy tạo hợp đồng với ngày mới hoặc từ chối đơn này."
)
APPROVE_NO_TEMPLATE_ERROR = "Chưa có mẫu hợp đồng mặc định. Hãy chọn một mẫu ở trang Mẫu hợp đồng."
REJECT_REASON_REQUIRED_ERROR = "Vui lòng nhập lý do từ chối."
