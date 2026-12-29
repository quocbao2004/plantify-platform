"""Nội dung thông báo trong web."""

REVIEW_INVITE = "Hãy đánh giá cây bạn đã nhận để giúp những khách hàng khác chọn cây."

ORDER_NEW = "Đơn mua mới {}".format
ORDER_STATUS = lambda code, status: f"Đơn hàng {code}: {status}"  # noqa: E731

CANCEL_REQUEST_NEW = "Khách yêu cầu hủy đơn {}".format
CANCEL_REQUEST_REJECTED = "Yêu cầu hủy đơn {} bị từ chối, cửa hàng tiếp tục chuẩn bị đơn".format
CANCEL_REQUEST_REFUNDED = "Đã hoàn tiền đơn hàng {}".format
CANCEL_REFUND_ACCOUNT_NEEDED = "Cần tài khoản ngân hàng để hoàn tiền đơn hàng {}".format
CANCEL_REFUND_ACCOUNT_NEEDED_BODY = "VNPay chưa hoàn được tiền. Vui lòng nhập tài khoản nhận để cửa hàng chuyển khoản."
CANCEL_REFUND_ACCOUNT_UPDATED = "Khách đã gửi tài khoản nhận hoàn tiền đơn hàng {}".format

RENTAL_NEW = "Yêu cầu thuê cây mới {}".format
RENTAL_STATUS = lambda code, status: f"Đơn thuê {code}: {status}"  # noqa: E731
RENTAL_STATUS_BODY = {
    "APPROVED": "Cửa hàng đã duyệt yêu cầu và đang lập hợp đồng.",
    "CONTRACT_SIGNED": "Hợp đồng đã ký. Vui lòng thanh toán cọc và kỳ đầu qua VNPay.",
    "PAID": "Cửa hàng đang chuẩn bị cây để giao cho bạn.",
    "HANDOVER": "Cây đã được giao. Vui lòng kiểm tra và xác nhận biên bản bàn giao.",
    "ACTIVE": "Hợp đồng bắt đầu có hiệu lực. Lịch chăm sóc định kỳ đã được lập.",
    "COMPLETED": "Hợp đồng đã thanh lý.",
    "CANCELLED": "Đơn thuê đã bị hủy.",
}

RENTAL_DELIVERY_FAILED = "Đơn thuê {code} giao không thành lần {count}".format
RENTAL_DELIVERY_FAILED_CUSTOMER = "Đơn thuê {code} chưa giao được".format
RENTAL_REBOOKED = "{reason}. Hệ thống đã hẹn giao lại ngày {day}.".format
RENTAL_REBOOK_NEEDED = "{reason}. Cần liên hệ khách và hẹn giao lại.{day}".format
RENTAL_REBOOKED_CUSTOMER = "Lý do: {reason}. Cửa hàng sẽ giao lại ngày {day}, cây vẫn được giữ cho bạn.".format
RENTAL_REBOOK_NEEDED_CUSTOMER = "Lý do: {reason}. Cửa hàng sẽ liên hệ để hẹn lại ngày giao, cây vẫn được giữ cho bạn.{day}".format

EXTENSION_NEW = lambda contract, months: f"Yêu cầu gia hạn {months} tháng cho hợp đồng {contract}"  # noqa: E731
EXTENSION_STATUS = {
    "APPROVED": "Gia hạn hợp đồng {} đã được duyệt, vui lòng thanh toán kỳ mới".format,
    "REJECTED": "Yêu cầu gia hạn hợp đồng {} bị từ chối".format,
    "PAID": "Đã gia hạn hợp đồng {}".format,
}

SHIPMENT_ASSIGNED = lambda kind, code: f"Bạn được giao {kind.lower()} {code}"  # noqa: E731
SHIPMENT_ACCEPTED = "Nhân viên {name} đã nhận vận đơn {code}".format
TASK_RESCHEDULED = "Việc {code} của bạn đổi lịch sang {moment}".format
VISIT_RESCHEDULED = "Lịch {job} của {code} đổi sang {moment}".format
VISIT_RESCHEDULED_BODY = "Lịch cũ: {old}. Nếu không tiện, vui lòng liên hệ cửa hàng để hẹn lại.".format
CARE_ASSIGNED = lambda code, day: f"Bạn được giao lượt chăm sóc {code} ngày {day}"  # noqa: E731

INVOICE_ISSUED = "Hóa đơn tiền thuê kỳ {period} ({amount}), hạn {due}".format
INVOICE_LATE = "Hóa đơn {code} đã quá hạn {days} ngày".format
INVOICE_CALL = "Cần gọi điện nhắc khách: hóa đơn {code} quá hạn {days} ngày".format
CARE_SUSPENDED = "Tạm ngừng chăm sóc cây hợp đồng {contract} do chưa thanh toán".format
CONTRACT_TERMINATED = "Hợp đồng {contract} chấm dứt do nợ tiền thuê quá 15 ngày".format
BUYOUT_DONE = "Bạn đã mua lại {codes} ({amount})".format
BUYOUT_ADMIN = "Khách mua lại {codes} của hợp đồng {contract}".format
SETTLEMENT_READY = "Đã quyết toán cọc hợp đồng {contract}".format
REFUND_ACCOUNT_NEEDED = "Cần tài khoản ngân hàng để hoàn cọc hợp đồng {contract}".format
REFUND_ACCOUNT_NEEDED_BODY = "VNPay chưa hoàn được tiền cọc. Vui lòng nhập tài khoản nhận để cửa hàng chuyển khoản."
REFUND_ACCOUNT_UPDATED = "Khách đã gửi tài khoản nhận hoàn cọc hợp đồng {contract}".format
