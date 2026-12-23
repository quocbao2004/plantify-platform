from datetime import timedelta

# BR-10: khách trả lần đầu trong 48 giờ sau khi ký hợp đồng.
PAYMENT_PERIOD = timedelta(hours=48)

PAYMENT_EXPIRED_REASON = "Quá hạn thanh toán lần đầu (48 giờ)."
PAYMENT_NOT_DUE_ERROR = "Đơn thuê này không còn chờ thanh toán."
PAYMENT_EXPIRED_ERROR = "Đã quá hạn thanh toán nên đơn thuê không còn hiệu lực."
PAYMENT_DONE_ERROR = "Đơn thuê này đã được thanh toán."
VNPAY_UNAVAILABLE_ERROR = "Cửa hàng chưa bật thanh toán VNPay. Vui lòng liên hệ cửa hàng."
COD_ALREADY_CHOSEN_ERROR = "Đơn thuê này đã chọn trả tiền mặt khi nhận cây."
