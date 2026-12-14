import re

from django.conf import settings
from django.db.models import Sum
from rest_framework import serializers

from apps.orders.constants.returns import (
    ADMIN_RETURN_REVIEW_FIELDS,
    RETURN_ADMIN_CANNOT_EDIT_CUSTOMER_FIELDS_ERROR,
    RETURN_ADMIN_INVALID_TRANSITION_ERROR,
    RETURN_DETAIL_MISMATCH_ERROR,
    RETURN_DETAIL_REQUIRED_ERROR,
    RETURN_DUPLICATE_ACTIVE_ERROR,
    RETURN_ORDER_NOT_COMPLETED_ERROR,
    RETURN_ORDER_NOT_OWNED_ERROR,
    RETURN_PROOF_ALLOWED_EXTENSIONS,
    RETURN_PROOF_INVALID_URL_ERROR,
    RETURN_PROOF_MAX_IMAGES,
    RETURN_PROOF_UPLOAD_PREFIX,
    RETURN_QTY_EXCEEDED_ERROR,
    RETURN_QTY_INVALID_ERROR,
    RETURN_REFUND_EXCEEDS_MAX_ERROR,
    RETURN_USER_CANNOT_EDIT_ADMIN_FIELDS_ERROR,
    RETURN_USER_ONLY_CANCEL_PENDING_ERROR,
)
from apps.orders.models import PurchaseOrder, PurchaseOrderDetail, ReturnRequest

PROOF_FILENAME = re.compile(
    r"[0-9a-f]{32}(?:" + "|".join(re.escape(ext) for ext in RETURN_PROOF_ALLOWED_EXTENSIONS) + ")"
)


def return_proof_url(request, filename):
    return request.build_absolute_uri(f"{settings.MEDIA_URL}{RETURN_PROOF_UPLOAD_PREFIX}/{filename}")


class ReturnRequestSerializer(serializers.ModelSerializer):
    order_code = serializers.CharField(source="order.order_code", read_only=True)
    user_name = serializers.CharField(source="user.full_name", read_only=True, default="")
    user_email = serializers.CharField(source="user.email", read_only=True)
    user_phone = serializers.CharField(source="user.phone", read_only=True, default="")

    plant_name = serializers.SerializerMethodField()
    plant_sku = serializers.SerializerMethodField()
    plant_size = serializers.SerializerMethodField()
    plant_image = serializers.SerializerMethodField()

    request_type_display = serializers.CharField(source="get_request_type_display", read_only=True)
    reason_display = serializers.CharField(source="get_reason_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    proof_images = serializers.ListField(
        child=serializers.CharField(max_length=500), max_length=RETURN_PROOF_MAX_IMAGES, required=False,
    )

    class Meta:
        model = ReturnRequest
        fields = [
            "id",
            "return_code",
            "order",
            "order_code",
            "order_detail",
            "plant_name",
            "plant_sku",
            "plant_size",
            "plant_image",
            "user",
            "user_name",
            "user_email",
            "user_phone",
            "request_type",
            "request_type_display",
            "reason",
            "reason_display",
            "status",
            "status_display",
            "quantity",
            "refund_amount",
            "customer_notes",
            "proof_images",
            "admin_notes",
            "resolution_action",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "return_code",
            "user",
            "created_at",
            "updated_at",
        ]

    def get_plant_name(self, obj):
        if obj.order_detail and obj.order_detail.plant_detail:
            plant = getattr(obj.order_detail.plant_detail, "plant", None)
            return plant.name if plant else ""
        return ""

    def get_plant_sku(self, obj):
        if obj.order_detail and obj.order_detail.plant_detail:
            return obj.order_detail.plant_detail.sku or ""
        return ""

    def get_plant_size(self, obj):
        if obj.order_detail and obj.order_detail.plant_detail:
            return obj.order_detail.plant_detail.size or ""
        return ""

    def get_plant_image(self, obj):
        try:
            if obj.order_detail and obj.order_detail.plant_detail:
                pd = obj.order_detail.plant_detail
                media = pd.media.filter(is_primary=True).first() or pd.media.first()
                return media.file_url if media else None
        except Exception:
            pass
        return None

    def validate_proof_images(self, urls):
        # Chỉ nhận ảnh do ReturnProofUploadView tạo, vì Admin sẽ mở các đường dẫn này.
        prefix = return_proof_url(self.context["request"], "")
        for url in urls:
            if not url.startswith(prefix) or not PROOF_FILENAME.fullmatch(url[len(prefix):]):
                raise serializers.ValidationError(RETURN_PROOF_INVALID_URL_ERROR)
        return urls

    def validate(self, attrs):
        if self.instance is None:
            return self._validate_create(attrs)
        user = self.context["request"].user
        is_own_cancellation = (
            self.instance.user_id == user.id
            and attrs.get("status") == ReturnRequest.ReturnStatus.CANCELLED
        )
        if user.is_staff and not is_own_cancellation:
            return self._validate_review(attrs)
        return self._validate_cancellation(attrs)

    def _validate_create(self, attrs):
        if set(self.initial_data) & ADMIN_RETURN_REVIEW_FIELDS:
            raise serializers.ValidationError(RETURN_USER_CANNOT_EDIT_ADMIN_FIELDS_ERROR)

        order = attrs["order"]
        if order.user_id != self.context["request"].user.id:
            raise serializers.ValidationError({"order": RETURN_ORDER_NOT_OWNED_ERROR})
        if order.status != PurchaseOrder.OrderStatus.COMPLETED:
            raise serializers.ValidationError({"order": RETURN_ORDER_NOT_COMPLETED_ERROR})

        order_detail = attrs.get("order_detail")
        if order_detail is None:
            raise serializers.ValidationError({"order_detail": RETURN_DETAIL_REQUIRED_ERROR})
        if order_detail.purchase_order_id != order.id:
            raise serializers.ValidationError({"order_detail": RETURN_DETAIL_MISMATCH_ERROR})

        # Khóa dòng sản phẩm để hai yêu cầu gửi cùng lúc không cùng qua được kiểm tra trùng.
        order_detail = PurchaseOrderDetail.objects.select_for_update().get(pk=order_detail.pk)
        status = ReturnRequest.ReturnStatus
        previous = ReturnRequest.objects.filter(order_detail=order_detail)
        if previous.filter(status__in=[status.PENDING, status.APPROVED]).exists():
            raise serializers.ValidationError({"order_detail": RETURN_DUPLICATE_ACTIVE_ERROR})

        quantity = attrs.get("quantity", 1)
        if quantity < 1:
            raise serializers.ValidationError({"quantity": RETURN_QTY_INVALID_ERROR})
        refunded = previous.filter(status=status.COMPLETED, refund_amount__gt=0).aggregate(
            total=Sum("quantity"),
        )["total"] or 0
        if quantity > order_detail.quantity - refunded:
            raise serializers.ValidationError({"quantity": RETURN_QTY_EXCEEDED_ERROR})

        if attrs.get("request_type") == ReturnRequest.ReturnType.REFUND:
            attrs["refund_amount"] = order_detail.unit_price * quantity
        return attrs

    def _validate_review(self, attrs):
        if set(self.initial_data) - ADMIN_RETURN_REVIEW_FIELDS:
            raise serializers.ValidationError(RETURN_ADMIN_CANNOT_EDIT_CUSTOMER_FIELDS_ERROR)

        instance = self.instance
        status = ReturnRequest.ReturnStatus
        next_status = attrs.get("status", instance.status)
        allowed = {
            status.PENDING: (status.APPROVED, status.REJECTED),
            status.APPROVED: (status.COMPLETED, status.REJECTED),
        }
        # Yêu cầu đã kết thúc (hoàn tất, từ chối, khách hủy) không sửa được nữa.
        if next_status not in (instance.status, *allowed.get(instance.status, ())) or instance.status not in allowed:
            raise serializers.ValidationError({"status": RETURN_ADMIN_INVALID_TRANSITION_ERROR})

        if "refund_amount" in attrs:
            max_refundable = (
                instance.order_detail.unit_price * instance.quantity
                if instance.order_detail
                else instance.order.total_amount
            )
            if not 0 <= attrs["refund_amount"] <= max_refundable:
                raise serializers.ValidationError({"refund_amount": RETURN_REFUND_EXCEEDS_MAX_ERROR})
        return attrs

    def _validate_cancellation(self, attrs):
        status = ReturnRequest.ReturnStatus
        if (
            set(self.initial_data) != {"status"}
            or attrs["status"] != status.CANCELLED
            or self.instance.status != status.PENDING
        ):
            raise serializers.ValidationError(RETURN_USER_ONLY_CANCEL_PENDING_ERROR)
        return attrs
