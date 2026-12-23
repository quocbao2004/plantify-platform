from django.db import models

CONTRACT_CODE_PREFIX = "HD"
CONTRACT_CODE_MAX_ATTEMPTS = 5

# Trên bản in, chỗ chưa có dữ liệu được chấm sẵn để điền tay.
BLANK_PLACEHOLDER = "......................"
SHORT_BLANK_PLACEHOLDER = "......"

MAX_DOCUMENT_NODES = 5000
MAX_DOCUMENT_DEPTH = 40


class TemplateKind(models.TextChoices):
    CONTRACT = "CONTRACT", "Mẫu hợp đồng"
    HEADER = "HEADER", "Đầu trang"
    FOOTER = "FOOTER", "Chân trang"


class FieldType:
    TEXT = "text"
    MONEY = "money"
    DATE = "date"


class FieldFormat:
    DEFAULT = "default"
    UPPERCASE = "uppercase"
    WORDS = "words"
    LONG = "long"


class FieldCondition:
    ALWAYS = "always"
    HIDE_IF_EMPTY = "hide_if_empty"


FIELD_FORMATS = {
    FieldType.TEXT: (FieldFormat.DEFAULT, FieldFormat.UPPERCASE),
    FieldType.MONEY: (FieldFormat.DEFAULT, FieldFormat.WORDS),
    FieldType.DATE: (FieldFormat.DEFAULT, FieldFormat.LONG),
}
FIELD_CONDITIONS = (FieldCondition.ALWAYS, FieldCondition.HIDE_IF_EMPTY)

COMPONENT_PLANT_TABLE = "plant_table"
COMPONENT_SIGNATURES = "signatures"

# (khóa, nhãn, kiểu dữ liệu)
CONTRACT_FIELD_GROUPS = (
    {
        "key": "contract",
        "label": "Hợp đồng",
        "fields": (
            ("contract.code", "Số hợp đồng", FieldType.TEXT),
            ("contract.sign_date", "Ngày ký", FieldType.DATE),
            ("contract.start_date", "Ngày bắt đầu", FieldType.DATE),
            ("contract.end_date", "Ngày kết thúc", FieldType.DATE),
            ("contract.rental_term", "Thời hạn thuê", FieldType.TEXT),
            ("contract.monthly_amount", "Tiền thuê mỗi tháng", FieldType.MONEY),
            ("contract.total_value", "Tổng giá trị", FieldType.MONEY),
            ("contract.deposit_amount", "Tiền cọc", FieldType.MONEY),
            ("contract.payment_plan", "Hình thức trả tiền", FieldType.TEXT),
            ("contract.care_interval", "Lịch chăm sóc", FieldType.TEXT),
            ("contract.delivery_address", "Địa điểm đặt cây", FieldType.TEXT),
            ("contract.order_code", "Mã đơn thuê", FieldType.TEXT),
        ),
    },
    {
        "key": "lessee",
        "label": "Khách thuê",
        "fields": (
            ("lessee.name", "Họ tên / Tên công ty", FieldType.TEXT),
            ("lessee.address", "Địa chỉ", FieldType.TEXT),
            ("lessee.id_number", "CCCD / Mã số thuế", FieldType.TEXT),
            ("lessee.representative", "Người đại diện", FieldType.TEXT),
            ("lessee.position", "Chức vụ", FieldType.TEXT),
            ("lessee.phone", "Số điện thoại", FieldType.TEXT),
            ("lessee.email", "Email", FieldType.TEXT),
        ),
    },
    {
        "key": "lessor",
        "label": "Cửa hàng",
        "fields": (
            ("lessor.name", "Tên cửa hàng", FieldType.TEXT),
            ("lessor.address", "Địa chỉ", FieldType.TEXT),
            ("lessor.tax_code", "Mã số thuế", FieldType.TEXT),
            ("lessor.representative", "Người đại diện", FieldType.TEXT),
            ("lessor.position", "Chức vụ", FieldType.TEXT),
            ("lessor.phone", "Số điện thoại", FieldType.TEXT),
            ("lessor.email", "Email", FieldType.TEXT),
            ("lessor.bank_account", "Số tài khoản", FieldType.TEXT),
            ("lessor.bank_name", "Ngân hàng", FieldType.TEXT),
        ),
    },
)

CONTRACT_COMPONENTS = (
    (COMPONENT_PLANT_TABLE, "Bảng danh sách cây thuê"),
    (COMPONENT_SIGNATURES, "Khối chữ ký hai bên"),
)

CONTRACT_FIELD_TYPES = {
    key: field_type
    for group in CONTRACT_FIELD_GROUPS
    for key, _label, field_type in group["fields"]
}
CONTRACT_COMPONENT_KEYS = frozenset(key for key, _label in CONTRACT_COMPONENTS)

LESSEE_FIELD_MAX_LENGTHS = {
    "name": 255,
    "address": 500,
    "id_number": 50,
    "representative": 255,
    "position": 100,
    "phone": 20,
    "email": 254,
}

TEMPLATE_IN_USE_ERROR = "Mẫu đang được dùng trong hợp đồng hoặc mẫu khác nên không thể xóa."
TEMPLATE_DEFAULT_DELETE_ERROR = "Không thể xóa mẫu mặc định. Hãy chọn mẫu khác làm mặc định trước."
TEMPLATE_KIND_LOCKED_ERROR = "Không thể đổi loại của mẫu đã tạo."
HEADER_KIND_ERROR = "Vui lòng chọn một mẫu đầu trang."
FOOTER_KIND_ERROR = "Vui lòng chọn một mẫu chân trang."
DOCUMENT_INVALID_ERROR = "Nội dung văn bản không hợp lệ."
DOCUMENT_TOO_LARGE_ERROR = "Nội dung văn bản quá dài."
DOCUMENT_EMPTY_ERROR = "Vui lòng nhập nội dung hợp đồng."
DOCUMENT_UNKNOWN_FIELD_ERROR = "Trường động không tồn tại: {key}."
ORDER_NOT_AVAILABLE_ERROR = "Đơn thuê này không còn ở trạng thái có thể lập hợp đồng."
ORDER_HAS_CONTRACT_ERROR = "Đơn thuê này đã có hợp đồng."
ORDER_LOCKED_ERROR = "Không thể đổi đơn thuê của hợp đồng đã lập."
CONTRACT_DATE_ERROR = "Ngày kết thúc phải sau ngày bắt đầu."
CONTRACT_LOCKED_ERROR = "Hợp đồng đã ký nên không thể sửa nội dung."
CONTRACT_DELETE_ERROR = "Chỉ xóa được hợp đồng ở trạng thái dự thảo."
CONTRACT_TRANSITION_ERROR = "Không thể chuyển hợp đồng từ “{current}” sang “{target}”."
CONTRACT_CODE_ERROR = "Không tạo được số hợp đồng. Vui lòng thử lại."
CONTRACT_CODE_TAKEN_ERROR = "Số hợp đồng này đã được dùng."

# Thông tin mẫu của bên cho thuê cho bản demo: quản lý thay bằng thông tin thật ở trang Mẫu hợp đồng ›
# Thông tin cửa hàng. Trang quản lý báo các ô vẫn còn giá trị mẫu để không ký nhầm hợp đồng thật.
SAMPLE_LESSOR = {
    "name": "K&B Plants",
    "address": "12 Đường số 3, Phường Tân Định, Quận 1, TP. Hồ Chí Minh",
    "tax_code": "0319999999",
    "representative": "Nguyễn Văn An",
    "position": "Giám đốc",
    "phone": "1900 6868",
    "email": "lienhe@kbplants.test",
    "bank_account": "0123456789",
    "bank_name": "Vietcombank - Chi nhánh TP. Hồ Chí Minh",
}
