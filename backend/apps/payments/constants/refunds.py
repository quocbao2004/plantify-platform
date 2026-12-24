RECEIPT_REQUIRED_ERROR = "Vui lòng tải lên ảnh biên lai chuyển khoản."
REFUND_ACCOUNT_NUMBER_ERROR = "Số tài khoản chỉ gồm 6 đến 20 chữ số."
REFUND_NOT_OPEN_ERROR = "Khoản này không ở trạng thái chờ hoàn tiền."
REFUND_NOT_PROCESSING_ERROR = "Khoản này không có lệnh hoàn VNPay nào đang xử lý."
REFUND_REFERENCE_REQUIRED_ERROR = "Vui lòng ghi mã giao dịch hoàn đã đối chiếu trên trang quản lý VNPay."
NOT_PAID_BY_VNPAY_ERROR = "Không tìm thấy giao dịch VNPay đã trả khoản này. Vui lòng chuyển khoản tay."
VNPAY_UNAVAILABLE_ERROR = "VNPay chưa được cấu hình. Vui lòng chuyển khoản tay."
VNPAY_REFUND_FAILED_ERROR = "VNPay chưa hoàn được tiền ({code}: {message}). Có thể chuyển khoản tay và tải biên lai lên."
VNPAY_REFUND_UNREACHABLE_ERROR = "Không kết nối được VNPay để hoàn tiền. Vui lòng thử lại hoặc chuyển khoản tay."
VNPAY_CHECK_UNREACHABLE_ERROR = "Chưa hỏi được kết quả từ VNPay. Vui lòng thử lại sau."

NOTE_UNKNOWN = "Không nhận được trả lời của VNPay nên chưa rõ lệnh hoàn đã tới hay chưa. Kiểm tra trước, đừng hoàn lại ngay."
NOTE_UNCLEAR = "VNPay báo lỗi {code} ({message}), chưa rõ lệnh hoàn có được nhận hay không. Kiểm tra trước, đừng hoàn lại ngay."
NOTE_ALREADY_SENT = "VNPay báo giao dịch này đã có lệnh hoàn đang xử lý."
NOTE_PROCESSING = "VNPay đã nhận lệnh hoàn và đang xử lý."
NOTE_SENT_TO_BANK = "VNPay đã gửi lệnh hoàn sang ngân hàng, chờ ngân hàng trả tiền cho khách."
NOTE_NOT_SHOWN = "VNPay chưa trả về kết quả của lệnh hoàn. Thử lại sau hoặc đối chiếu trên trang quản lý VNPay."
NOTE_REJECTED = "VNPay từ chối lệnh hoàn. Có thể gửi lại hoặc chuyển khoản tay."
NOTE_MARKED_FAILED = "Đã đối chiếu: VNPay không hoàn khoản này. Có thể gửi lại hoặc chuyển khoản tay."

# Ý nghĩa mã trả về của API hoàn tiền VNPay.
VNPAY_REFUND_MESSAGES = {
    "02": "Sai mã kết nối (TmnCode)",
    "03": "Dữ liệu gửi sang sai định dạng",
    "91": "Không tìm thấy giao dịch cần hoàn",
    "95": "Giao dịch gốc không thành công nên không hoàn được",
    "97": "Sai chữ ký",
}
