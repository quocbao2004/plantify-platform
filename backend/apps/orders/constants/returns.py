CUSTOMER_RETURN_EDITABLE_FIELDS = frozenset({
    "order",
    "order_detail",
    "request_type",
    "reason",
    "quantity",
    "customer_notes",
    "proof_images",
})

ADMIN_RETURN_REVIEW_FIELDS = frozenset({
    "status",
    "resolution_action",
    "refund_amount",
    "admin_notes",
})

RETURN_PROOF_ALLOWED_EXTENSIONS = (".jpg", ".jpeg", ".png", ".webp", ".gif")
RETURN_PROOF_MAX_BYTES = 5 * 1024 * 1024
RETURN_PROOF_UPLOAD_PREFIX = "returns/proofs"

RETURN_ORDER_NOT_OWNED_ERROR = "Bạn không có quyền gửi yêu cầu đổi trả cho đơn hàng này."
RETURN_ORDER_NOT_COMPLETED_ERROR = "Chỉ có thể gửi yêu cầu đổi trả cho đơn hàng đã hoàn thành."
RETURN_DETAIL_REQUIRED_ERROR = "Vui lòng chọn sản phẩm cần đổi trả trong đơn hàng."
RETURN_DETAIL_MISMATCH_ERROR = "Sản phẩm được chọn không thuộc đơn hàng này."
RETURN_QTY_INVALID_ERROR = "Số lượng cây đổi trả phải lớn hơn 0."
RETURN_QTY_EXCEEDED_ERROR = "Số lượng cây đổi trả vượt quá số lượng đã mua."
RETURN_DUPLICATE_ACTIVE_ERROR = "Sản phẩm này đang có yêu cầu đổi trả chờ xử lý hoặc đã duyệt."
RETURN_ADMIN_CANNOT_EDIT_CUSTOMER_FIELDS_ERROR = (
    "Admin không được phép chỉnh sửa thông tin yêu cầu do khách hàng gửi."
)
RETURN_USER_CANNOT_EDIT_ADMIN_FIELDS_ERROR = (
    "Khách hàng không được phép chỉnh sửa thông tin thẩm định của Admin."
)
RETURN_USER_ONLY_CANCEL_PENDING_ERROR = (
    "Chỉ có thể chỉnh sửa hoặc hủy yêu cầu khi đang ở trạng thái Chờ xét duyệt."
)
RETURN_ADMIN_INVALID_TRANSITION_ERROR = (
    "Không thể chuyển yêu cầu đổi trả sang trạng thái này."
)
RETURN_REFUND_EXCEEDS_MAX_ERROR = (
    "Số tiền hoàn lại không được vượt quá giá trị sản phẩm / đơn hàng."
)
RETURN_PROOF_MISSING_ERROR = "Vui lòng chọn ảnh bằng chứng để tải lên."
RETURN_PROOF_INVALID_EXT_ERROR = (
    "Định dạng ảnh không hợp lệ. Vui lòng chọn JPG, PNG, WEBP hoặc GIF."
)
RETURN_PROOF_TOO_LARGE_ERROR = "Dung lượng ảnh vượt quá giới hạn 5MB."
CANCEL_ORDER_ONLY_PENDING_ERROR = (
    "Chỉ có thể hủy đơn hàng COD đang ở trạng thái Chờ xử lý."
)
