from datetime import time

from django.db import models


class DeliverySlot(models.TextChoices):
    """BR-24: giao trong 08:00–17:30, khách được chọn buổi."""

    MORNING = "MORNING", "Buổi sáng (08:00 – 12:00)"
    AFTERNOON = "AFTERNOON", "Buổi chiều (13:30 – 17:30)"


SLOT_START = {DeliverySlot.MORNING: time(8, 0), DeliverySlot.AFTERNOON: time(13, 30)}

NOT_PAID_ERROR = "Chỉ gán cây cho đơn đã thanh toán lần đầu."
DELIVERY_STARTED_ERROR = "Cây đã được mang đi giao nên không đổi được nữa."
WRONG_COUNT_ERROR = "{name}: cần chọn đúng {quantity} cây, đang chọn {picked}."
ASSET_NOT_USABLE_ERROR = "Cây {code} không còn rảnh hoặc không đủ khỏe để giao. Vui lòng chọn cây khác."
ASSET_WRONG_LINE_ERROR = "Cây {code} không thuộc loại cây trong đơn này."
ASSET_MISSING_ERROR = "Có cây vừa bị xóa khỏi kho. Vui lòng tải lại danh sách cây."
DELIVERY_DATE_PAST_ERROR = "Ngày giao không được trước hôm nay."
DELIVERY_DATE_LATE_ERROR = "Ngày giao không được sau ngày bắt đầu thuê."

COD_NOTE = "Khách trả tiền mặt khi nhận cây: thu {amount} đ (cọc, tiền thuê kỳ đầu, phí giao)"
