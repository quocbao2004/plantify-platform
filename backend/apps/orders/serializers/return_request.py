from decimal import Decimal
from rest_framework import serializers

from apps.orders.constants.returns import (
    ADMIN_RETURN_REVIEW_FIELDS,
    CUSTOMER_RETURN_EDITABLE_FIELDS,
    RETURN_ADMIN_CANNOT_EDIT_CUSTOMER_FIELDS_ERROR,
    RETURN_ADMIN_INVALID_TRANSITION_ERROR,
    RETURN_DETAIL_MISMATCH_ERROR,
    RETURN_DETAIL_REQUIRED_ERROR,
    RETURN_DUPLICATE_ACTIVE_ERROR,
    RETURN_ORDER_NOT_COMPLETED_ERROR,
    RETURN_ORDER_NOT_OWNED_ERROR,
    RETURN_QTY_EXCEEDED_ERROR,
    RETURN_QTY_INVALID_ERROR,
    RETURN_REFUND_EXCEEDS_MAX_ERROR,
    RETURN_USER_CANNOT_EDIT_ADMIN_FIELDS_ERROR,
    RETURN_USER_ONLY_CANCEL_PENDING_ERROR,
)
from apps.orders.models import PurchaseOrder, ReturnRequest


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

    def validate(self, attrs):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        is_staff = bool(user and user.is_staff)
        raw_keys = set(getattr(self, "initial_data", {}).keys())

        if self.instance is None:
            return self._validate_create(attrs, user, is_staff, raw_keys)
        return self._validate_update(attrs, is_staff, raw_keys)

    def _validate_create(self, attrs, user, is_staff: bool, raw_keys: set[str]):
        if not is_staff and (raw_keys & ADMIN_RETURN_REVIEW_FIELDS):
            raise serializers.ValidationError(RETURN_USER_CANNOT_EDIT_ADMIN_FIELDS_ERROR)

        order = attrs.get("order")
        order_detail = attrs.get("order_detail")
        quantity = attrs.get("quantity", 1)
        request_type = attrs.get("request_type", ReturnRequest.ReturnType.EXCHANGE)

        if not is_staff and order and user and order.user_id != user.id:
            raise serializers.ValidationError({"order": RETURN_ORDER_NOT_OWNED_ERROR})

        if order and order.status != PurchaseOrder.OrderStatus.COMPLETED:
            raise serializers.ValidationError({"order": RETURN_ORDER_NOT_COMPLETED_ERROR})

        if order_detail is None:
            raise serializers.ValidationError({"order_detail": RETURN_DETAIL_REQUIRED_ERROR})

        if order and order_detail.purchase_order_id != order.id:
            raise serializers.ValidationError({"order_detail": RETURN_DETAIL_MISMATCH_ERROR})

        if quantity < 1:
            raise serializers.ValidationError({"quantity": RETURN_QTY_INVALID_ERROR})

        if quantity > order_detail.quantity:
            raise serializers.ValidationError({"quantity": RETURN_QTY_EXCEEDED_ERROR})

        has_active_request = ReturnRequest.objects.filter(
            order_detail=order_detail,
            status__in=[
                ReturnRequest.ReturnStatus.PENDING,
                ReturnRequest.ReturnStatus.APPROVED,
            ],
        ).exists()
        if has_active_request:
            raise serializers.ValidationError({"order_detail": RETURN_DUPLICATE_ACTIVE_ERROR})

        if request_type == ReturnRequest.ReturnType.REFUND:
            attrs["refund_amount"] = (order_detail.unit_price * quantity).quantize(Decimal("0.01"))
        else:
            attrs["refund_amount"] = Decimal("0.00")

        attrs["status"] = ReturnRequest.ReturnStatus.PENDING
        return attrs

    def _validate_update(self, attrs, is_staff: bool, raw_keys: set[str]):
        instance = self.instance

        if is_staff:
            if raw_keys & CUSTOMER_RETURN_EDITABLE_FIELDS:
                raise serializers.ValidationError(RETURN_ADMIN_CANNOT_EDIT_CUSTOMER_FIELDS_ERROR)

            next_status = attrs.get("status", instance.status)
            if next_status != instance.status:
                allowed = {
                    ReturnRequest.ReturnStatus.PENDING: (
                        ReturnRequest.ReturnStatus.APPROVED,
                        ReturnRequest.ReturnStatus.REJECTED,
                    ),
                    ReturnRequest.ReturnStatus.APPROVED: (
                        ReturnRequest.ReturnStatus.COMPLETED,
                        ReturnRequest.ReturnStatus.REJECTED,
                    ),
                }
                if next_status not in allowed.get(instance.status, ()):
                    raise serializers.ValidationError({"status": RETURN_ADMIN_INVALID_TRANSITION_ERROR})

            refund_amount = attrs.get("refund_amount", instance.refund_amount)
            if refund_amount is not None:
                max_refundable = (
                    instance.order_detail.total_price
                    if instance.order_detail
                    else instance.order.total_amount
                )
                if refund_amount < 0 or refund_amount > max_refundable:
                    raise serializers.ValidationError({"refund_amount": RETURN_REFUND_EXCEEDS_MAX_ERROR})
            return attrs

        # Non-staff user update: strictly locked to PENDING state & no admin fields
        if instance.status != ReturnRequest.ReturnStatus.PENDING:
            raise serializers.ValidationError(RETURN_USER_ONLY_CANCEL_PENDING_ERROR)

        disallowed_admin_keys = raw_keys & (ADMIN_RETURN_REVIEW_FIELDS - {"status"})
        if disallowed_admin_keys:
            raise serializers.ValidationError(RETURN_USER_CANNOT_EDIT_ADMIN_FIELDS_ERROR)

        if "status" in attrs and attrs["status"] not in (
            ReturnRequest.ReturnStatus.PENDING,
            ReturnRequest.ReturnStatus.CANCELLED,
        ):
            raise serializers.ValidationError({"status": RETURN_USER_CANNOT_EDIT_ADMIN_FIELDS_ERROR})

        return attrs
