"""Bước 7-8: thu hồi cây khi hết hạn và quyết toán cọc."""

# Khách xác nhận biên bản thu hồi trên web; quá hạn thì tự chốt.
RETURN_CONFIRM_HOURS = 48
# BR-08: hoàn cọc trong 7 ngày làm việc sau thu hồi.
REFUND_WITHIN_WORKDAYS = 7
# Khoản thiếu (cọc không đủ trừ) khách trả trong 7 ngày.
SHORTFALL_PAYMENT_DAYS = 7

NOT_RENTAL_RETURN_ERROR = "Vận đơn này không phải thu hồi cây thuê."
USE_RECALL_ERROR = "Vận đơn thu hồi cây thuê cần lập biên bản thu hồi."
RECALL_NOT_READY_ERROR = "Vận đơn chưa ở bước thu hồi nên chưa lập được biên bản."
RECALL_TOO_EARLY_ERROR = "Hợp đồng chưa đến ngày kết thúc nên chưa thu hồi được."
RECALL_PLANTS_ERROR = "Biên bản phải ghi đủ mọi cây của hợp đồng, mỗi cây một lần."
RECALL_PHOTO_ERROR = "Cần chụp ảnh cây {code} lúc thu hồi."
NO_PENDING_RETURN_ERROR = "Không có biên bản thu hồi đang chờ khách xác nhận."
DISPUTE_REQUIRED_ERROR = "Vui lòng ghi rõ ý kiến về biên bản thu hồi."
NO_DISPUTE_ERROR = "Biên bản thu hồi không có ý kiến nào đang chờ xem xét."
RESPONSE_REQUIRED_ERROR = "Vui lòng ghi phản hồi cho khách."

SETTLEMENT_EXISTS_ERROR = "Hợp đồng này đã có phiếu quyết toán."
SETTLEMENT_NOT_READY_ERROR = "Chưa quyết toán được: {reasons}"
NOT_REFUNDING_ERROR = "Phiếu quyết toán không có khoản hoàn cọc đang chờ."
NOT_AWAITING_PAYMENT_ERROR = "Phiếu quyết toán không có khoản nào khách cần trả."
RECEIPT_REQUIRED_ERROR = "Vui lòng tải lên ảnh biên lai chuyển khoản."
REFUND_ACCOUNT_LOCKED_ERROR = "Khoản hoàn cọc đã xử lý xong nên không đổi được tài khoản nhận."
REFUND_ACCOUNT_NUMBER_ERROR = "Số tài khoản chỉ gồm 6 đến 20 chữ số."
NO_DEPOSIT_PAYMENT_ERROR = "Không tìm thấy giao dịch VNPay đã trả cọc. Vui lòng chuyển khoản tay."
VNPAY_REFUND_FAILED_ERROR = "VNPay chưa hoàn được tiền ({code}: {message}). Có thể chuyển khoản tay và tải biên lai lên."
VNPAY_REFUND_UNREACHABLE_ERROR = "Không kết nối được VNPay để hoàn tiền. Vui lòng thử lại hoặc chuyển khoản tay."

BLOCK_NO_RETURN = "chưa có biên bản thu hồi"
BLOCK_RETURN_PENDING = "khách chưa xác nhận biên bản thu hồi"
BLOCK_RETURN_DISPUTED = "ý kiến của khách về biên bản thu hồi chưa được phản hồi"
BLOCK_DAMAGE_REVIEW = "còn biên bản hư hỏng chưa đánh giá"
BLOCK_COMPENSATION_OPEN = "còn khoản bồi thường đang trong hạn hoặc đang khiếu nại"

RECALL_LOCATION = "Kho trung tâm (thu hồi từ hợp đồng {code})"
REFUND_REASON = (
    "Hoàn cọc hợp đồng {code}: cọc {deposit:,.0f} − bồi thường {compensation:,.0f} − nợ thuê {rent:,.0f}"
    " − mua lại cây {buyout:,.0f}"
)
REPLACEMENT_CANCELLED_NOTE = "Hủy đổi cây vì hợp đồng đã thu hồi."

# Ý nghĩa mã trả về của API hoàn tiền VNPay.
VNPAY_REFUND_MESSAGES = {
    "02": "Sai mã kết nối (TmnCode)",
    "03": "Dữ liệu gửi sang sai định dạng",
    "91": "Không tìm thấy giao dịch cần hoàn",
    "94": "Giao dịch này đã có yêu cầu hoàn đang xử lý",
    "95": "Giao dịch gốc không thành công nên không hoàn được",
    "97": "Sai chữ ký",
    "99": "Lỗi khác",
}
