"""Hóa đơn hằng tháng khi khách trả theo tháng (BR-12) và xử lý chậm thanh toán (BR-13)."""

# BR-12: hóa đơn kỳ kế tiếp phát hành 5 ngày trước ngày bắt đầu kỳ; hạn trả là ngày bắt đầu kỳ.
ISSUE_DAYS_BEFORE = 5
INVOICE_CODE_PREFIX = "HDT"

# BR-13: số ngày quá hạn cho từng bước xử lý.
FIRST_REMINDER_DAYS = 1
SECOND_REMINDER_DAYS = 3
SUSPEND_CARE_DAYS = 7
TERMINATE_DAYS = 15

NOT_PAYABLE_ERROR = "Hóa đơn này không còn chờ thanh toán."
NOT_ISSUED_ERROR = "Hóa đơn chưa đến ngày phát hành."
SETTLED_ERROR = "Hợp đồng đã quyết toán cọc; tiền thuê còn nợ đã được trừ vào cọc."
CARE_SUSPENDED_ERROR = "Hợp đồng đang tạm ngừng chăm sóc vì khách chưa thanh toán tiền thuê quá 7 ngày."
MARK_PAID_METHOD_ERROR = "Chỉ ghi nhận thủ công khoản thu chuyển khoản hoặc tiền mặt."

TERMINATION_NOTE = "Thu hồi cây do khách nợ tiền thuê quá 15 ngày (hợp đồng {contract})."

ISSUED_SUBJECT = "Plantify - Hóa đơn tiền thuê kỳ {period} hợp đồng {contract}"
ISSUED_BODY = (
    "Chào {name},\n\n"
    "Hóa đơn {code} tiền thuê cây kỳ {period} ({start} - {end}) của hợp đồng {contract} là {amount}.\n"
    "Hạn thanh toán: {due}. Bạn có thể thanh toán qua VNPay trong mục Thuê cây trên trang Đơn hàng.\n\n"
    "Plantify"
)
REMINDER_SUBJECT = "Plantify - Nhắc thanh toán lần {level}: hóa đơn {code} đã quá hạn"
REMINDER_BODY = (
    "Chào {name},\n\n"
    "Hóa đơn {code} ({amount}) của hợp đồng {contract} đã quá hạn {days} ngày (hạn {due}).\n"
    "Quá hạn 7 ngày, cửa hàng sẽ tạm ngừng chăm sóc cây; quá hạn 15 ngày, hợp đồng bị chấm dứt, "
    "cây được thu hồi và tiền nợ trừ vào cọc.\n"
    "Vui lòng thanh toán trong mục Thuê cây trên trang Đơn hàng.\n\n"
    "Plantify"
)
SUSPENDED_SUBJECT = "Plantify - Tạm ngừng chăm sóc cây hợp đồng {contract}"
SUSPENDED_BODY = (
    "Chào {name},\n\n"
    "Hóa đơn {code} đã quá hạn {days} ngày nên cửa hàng tạm ngừng chăm sóc cây của hợp đồng {contract}. "
    "Lịch chăm sóc tiếp tục ngay khi bạn thanh toán.\n"
    "Quá hạn 15 ngày (ngày {terminate}), hợp đồng sẽ bị chấm dứt và cây được thu hồi.\n\n"
    "Plantify"
)
TERMINATED_SUBJECT = "Plantify - Chấm dứt hợp đồng {contract} do chưa thanh toán"
TERMINATED_BODY = (
    "Chào {name},\n\n"
    "Hóa đơn {code} đã quá hạn {days} ngày nên hợp đồng {contract} chấm dứt từ hôm nay. "
    "Nhân viên sẽ liên hệ để thu hồi cây; tiền thuê còn nợ ({owed}) được trừ vào tiền cọc khi quyết toán.\n\n"
    "Plantify"
)
