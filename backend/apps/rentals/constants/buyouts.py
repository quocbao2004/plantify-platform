"""Mua lại cây đang thuê (BR-22, Bước 7)."""
from decimal import Decimal

# Giá mua = giá bán − 50% tiền thuê đã trả cho cây đó, không thấp hơn 30% giá bán.
RENT_CREDIT_RATE = Decimal("0.5")
MIN_PRICE_RATE = Decimal("0.3")

SOLD_LOCATION = "Đã bán cho khách (hợp đồng {code})"

NOT_ACTIVE_ERROR = "Chỉ mua lại được cây khi hợp đồng đang hiệu lực."
TERMINATED_ERROR = "Hợp đồng đã chấm dứt do nợ tiền thuê nên không mua lại cây được."
NO_PLANTS_ERROR = "Chọn ít nhất một cây để mua lại."
PLANT_NOT_AVAILABLE_ERROR = "Cây {code} không thuộc hợp đồng hoặc đã được mua lại."
PLANT_RENT_ONLY_ERROR = "Cây {code} chỉ cho thuê, không bán nên không mua lại được."
PLANT_UNDER_REVIEW_ERROR = "Cây {code} đang có biên bản hư hỏng chờ xử lý nên chưa mua lại được."
DEPOSIT_TOO_LOW_ERROR = "Tiền cọc còn lại ({available:,.0f} đ) không đủ để cấn trừ {amount:,.0f} đ. Hãy thanh toán qua VNPay."
NOT_PAYABLE_ERROR = "Yêu cầu mua lại này không còn chờ thanh toán."
