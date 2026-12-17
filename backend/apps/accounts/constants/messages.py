"""Account and authentication constants, messages, and regex patterns."""

# Phone configuration
PHONE_MAX_LENGTH = 20
PHONE_REGEX = r"^(?:0[35789]\d{8}|\+?84[35789]\d{8})$"
ID_CARD_MAX_LENGTH = 20
ID_CARD_REGEX = r"^\d{9,12}$"
ADDRESS_MAX_LENGTH = 255
FULL_NAME_MIN_LENGTH = 2
FULL_NAME_MAX_LENGTH = 255

# Phone change OTP configuration
PHONE_OTP_LENGTH = 6
PHONE_OTP_TTL_SECONDS = 300
PHONE_OTP_RESEND_COOLDOWN_SECONDS = 60
PHONE_OTP_MAX_ATTEMPTS = 5
PHONE_OTP_CACHE_PREFIX = "accounts:phone_otp"
PHONE_OTP_EMAIL_SUBJECT = "[K&B Plants] Mã OTP xác nhận đổi số điện thoại"
PHONE_OTP_EMAIL_BODY = (
    "Xin chào {full_name},\n\n"
    "Mã OTP xác nhận đổi số điện thoại của bạn tại K&B Plants là: {otp_code}\n"
    "Mã có hiệu lực trong {minutes} phút. Vui lòng không chia sẻ mã này cho bất kỳ ai.\n\n"
    "Trân trọng,\nK&B Plants"
)

# Validation & Error Messages
FULL_NAME_INVALID_ERROR = "Họ và tên phải có từ 2 đến 255 ký tự."
ID_CARD_INVALID_ERROR = "Số CCCD/CMND phải gồm từ 9 đến 12 chữ số."
PHONE_REQUIRED_ERROR = "Số điện thoại là trường bắt buộc."
PHONE_INVALID_ERROR = "Số điện thoại Việt Nam không hợp lệ."
PHONE_ALREADY_EXISTS_ERROR = "Số điện thoại này đã được liên kết với một tài khoản khác."
PHONE_UNCHANGED_ERROR = "Số điện thoại mới phải khác số điện thoại hiện tại."
PHONE_OTP_REQUIRED_ERROR = "Vui lòng xác nhận mã OTP được gửi tới Gmail trước khi đổi số điện thoại."
PHONE_OTP_EXPIRED_ERROR = "Mã OTP không tồn tại hoặc đã hết hạn. Vui lòng gửi lại mã mới."
PHONE_OTP_INVALID_ERROR = "Mã OTP không chính xác. Vui lòng kiểm tra lại."
PHONE_OTP_TOO_MANY_ATTEMPTS_ERROR = "Bạn đã nhập sai OTP quá nhiều lần. Vui lòng yêu cầu mã mới."
PHONE_OTP_COOLDOWN_ERROR = "Vui lòng đợi {seconds} giây trước khi gửi lại mã OTP."
PHONE_OTP_SEND_FAILED_ERROR = "Không thể gửi mã OTP qua email. Vui lòng thử lại sau."
PHONE_OTP_SENT_MESSAGE = "Mã OTP đã được gửi đến email của bạn."
PHONE_OTP_VERIFIED_MESSAGE = "Xác nhận mã OTP thành công. Bạn có thể lưu số điện thoại mới."

EMAIL_REQUIRED_ERROR = "Email là trường bắt buộc."
EMAIL_ALREADY_EXISTS_ERROR = "Địa chỉ email này đã được sử dụng trên hệ thống."

# Password reset (email link) and password change
PASSWORD_RESET_COOLDOWN_SECONDS = 60
PASSWORD_RESET_CACHE_PREFIX = "accounts:password_reset"
PASSWORD_RESET_PATH = "/reset-password"
PASSWORD_RESET_EMAIL_SUBJECT = "[K&B Plants] Đặt lại mật khẩu"
PASSWORD_RESET_EMAIL_BODY = (
    "Xin chào {full_name},\n\n"
    "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản K&B Plants của bạn.\n"
    "Mở đường dẫn sau để đặt mật khẩu mới (hiệu lực {minutes} phút, chỉ dùng được một lần):\n\n"
    "{link}\n\n"
    "Nếu bạn không yêu cầu, hãy bỏ qua email này; mật khẩu hiện tại vẫn giữ nguyên.\n\n"
    "Trân trọng,\nK&B Plants"
)
PASSWORD_RESET_SENT_MESSAGE = (
    "Nếu email này đã đăng ký tài khoản, chúng tôi đã gửi đường dẫn đặt lại mật khẩu. "
    "Vui lòng kiểm tra hộp thư (cả mục Spam)."
)
PASSWORD_RESET_LINK_INVALID_ERROR = "Đường dẫn đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng gửi yêu cầu mới."
PASSWORD_RESET_DONE_MESSAGE = "Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới."
PASSWORD_CURRENT_WRONG_ERROR = "Mật khẩu hiện tại không đúng."
PASSWORD_SAME_AS_OLD_ERROR = "Mật khẩu mới phải khác mật khẩu hiện tại."
PASSWORD_CHANGED_MESSAGE = "Đổi mật khẩu thành công."
