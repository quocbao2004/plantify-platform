from datetime import timedelta

# Bước 3: khách ký trong 3 ngày kể từ khi có hợp đồng.
SIGNING_PERIOD = timedelta(days=3)

SIGNING_CODE_DIGITS = 6
SIGNING_CODE_LIFETIME = timedelta(minutes=10)
SIGNING_CODE_RESEND_DELAY = timedelta(seconds=60)
SIGNING_CODE_MAX_ATTEMPTS = 5
SIGNING_CODES_PER_HOUR = 5

SIGNING_EXPIRED_REASON = "Quá hạn ký hợp đồng (3 ngày)."
SIGNING_EXPIRED_ERROR = "Hợp đồng đã quá hạn ký nên không còn hiệu lực."
NOT_SIGNABLE_ERROR = "Hợp đồng này không còn chờ ký."
SIGNING_START_DATE_PASSED_ERROR = (
    "Ngày bắt đầu thuê đã qua nên chưa ký được. Vui lòng liên hệ cửa hàng để đổi ngày."
)
CONTRACT_CHANGED_ERROR = "Cửa hàng vừa cập nhật hợp đồng. Vui lòng xem lại trước khi ký."
CODE_WRONG_ERROR = "Mã xác nhận không đúng. Bạn còn {remaining} lần nhập."
CODE_EXPIRED_ERROR = "Mã xác nhận đã hết hiệu lực. Vui lòng gửi mã mới."
CODE_LIMIT_ERROR = "Bạn đã yêu cầu quá nhiều mã. Vui lòng thử lại sau 1 giờ."
CODE_SEND_ERROR = "Chưa gửi được mã xác nhận. Vui lòng thử lại sau ít phút."

CODE_EMAIL_SUBJECT = "Mã xác nhận ký hợp đồng thuê cây"
CODE_EMAIL_BODY = """Xin chào {name},

Mã xác nhận để ký hợp đồng thuê cây {contract_code} là: {code}

Mã có hiệu lực trong {minutes} phút. Nhập mã này nghĩa là bạn đồng ý ký hợp đồng.
Không đưa mã cho bất kỳ ai, kể cả nhân viên cửa hàng. Nếu bạn không yêu cầu mã, hãy bỏ qua email này.
"""

SIGNATURE_LINE = "{name} đã ký điện tử lúc {time}, xác nhận bằng mã gửi tới {email}."
