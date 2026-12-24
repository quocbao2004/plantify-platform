from datetime import datetime, time

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from apps.rentals.constants.contracts import (
    CONTRACT_CODE_TAKEN_ERROR,
    CONTRACT_DATE_ERROR,
    DOCUMENT_EMPTY_ERROR,
    FOOTER_KIND_ERROR,
    HEADER_KIND_ERROR,
    LESSEE_FIELD_MAX_LENGTHS,
    ORDER_LOCKED_ERROR,
    SAMPLE_LESSOR,
    TEMPLATE_KIND_LOCKED_ERROR,
    TemplateKind,
)
from apps.rentals.models import ContractTemplate, LessorProfile, RentalContract, RentalOrder
from apps.rentals.services.contract_documents import (
    ContractData,
    DocumentError,
    is_blank_document,
    validate_document,
)
from apps.rentals.services.contracts import create_contract, update_contract

# Ngày ký chỉ có ý nghĩa theo ngày; giữa trưa tránh lệch ngày khi đổi múi giờ.
SIGN_TIME = time(12)


class DocumentField(serializers.JSONField):
    """Editor document (JSON) limited to the nodes the renderer supports."""

    def to_internal_value(self, data):
        document = super().to_internal_value(data)
        try:
            validate_document(document)
        except DocumentError as error:
            raise serializers.ValidationError(str(error)) from error
        return document


class LessorProfileSerializer(serializers.ModelSerializer):
    # Ô còn trống thì hợp đồng in "......"; ô còn giá trị mẫu thì chưa phải thông tin thật của cửa hàng.
    missing_fields = serializers.SerializerMethodField()
    sample_fields = serializers.SerializerMethodField()

    def get_missing_fields(self, profile) -> list[str]:
        return [name for name in SAMPLE_LESSOR if not (getattr(profile, name) or "").strip()]

    def get_sample_fields(self, profile) -> list[str]:
        # Tên và số điện thoại mẫu trùng thông tin thật của cửa hàng nên không tính.
        return [
            name
            for name, value in SAMPLE_LESSOR.items()
            if name not in ("name", "phone") and getattr(profile, name) == value
        ]

    class Meta:
        model = LessorProfile
        fields = [
            "name",
            "address",
            "tax_code",
            "representative",
            "position",
            "phone",
            "email",
            "bank_account",
            "bank_name",
            "missing_fields",
            "sample_fields",
        ]
        read_only_fields = ["missing_fields", "sample_fields"]


class LesseeInfoSerializer(serializers.Serializer):
    def get_fields(self):
        return {
            name: serializers.CharField(
                max_length=max_length, required=False, allow_blank=True, default=""
            )
            for name, max_length in LESSEE_FIELD_MAX_LENGTHS.items()
        }


def _header_field():
    return serializers.PrimaryKeyRelatedField(
        queryset=ContractTemplate.objects.filter(kind=TemplateKind.HEADER),
        required=False,
        allow_null=True,
        error_messages={"does_not_exist": HEADER_KIND_ERROR},
    )


def _footer_field():
    return serializers.PrimaryKeyRelatedField(
        queryset=ContractTemplate.objects.filter(kind=TemplateKind.FOOTER),
        required=False,
        allow_null=True,
        error_messages={"does_not_exist": FOOTER_KIND_ERROR},
    )


class ContractTemplateListSerializer(serializers.ModelSerializer):
    kind_display = serializers.CharField(source="get_kind_display", read_only=True)

    class Meta:
        model = ContractTemplate
        fields = ["id", "name", "kind", "kind_display", "is_default", "updated_at"]
        read_only_fields = fields


class ContractTemplateSerializer(serializers.ModelSerializer):
    content = DocumentField()
    header = _header_field()
    footer = _footer_field()

    class Meta:
        model = ContractTemplate
        fields = [
            "id",
            "name",
            "kind",
            "content",
            "header",
            "footer",
            "repeat_header",
            "repeat_footer",
            "is_default",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
        # Mẫu mặc định cũ được bỏ chọn khi lưu, nên không để validator chặn trước.
        validators = []

    def validate_kind(self, value):
        if self.instance and self.instance.kind != value:
            raise serializers.ValidationError(TEMPLATE_KIND_LOCKED_ERROR)
        return value

    def validate_content(self, value):
        if is_blank_document(value):
            raise serializers.ValidationError(DOCUMENT_EMPTY_ERROR)
        return value

    def validate(self, attrs):
        kind = attrs.get("kind", self.instance.kind if self.instance else TemplateKind.CONTRACT)
        if kind != TemplateKind.CONTRACT:
            attrs["header"] = attrs["footer"] = None
        return attrs

    @transaction.atomic
    def save(self, **kwargs):
        if self.validated_data.get("is_default"):
            kind = self.instance.kind if self.instance else self.validated_data.get(
                "kind", TemplateKind.CONTRACT
            )
            ContractTemplate.objects.filter(kind=kind, is_default=True).update(is_default=False)
        return super().save(**kwargs)


class AdminRentalContractListSerializer(serializers.ModelSerializer):
    order_code = serializers.CharField(source="rental_order.order_code", read_only=True)
    customer_name = serializers.CharField(source="rental_order.recipient_name", read_only=True)
    customer_phone = serializers.CharField(source="rental_order.recipient_phone", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = RentalContract
        fields = [
            "id",
            "contract_code",
            "rental_order",
            "order_code",
            "customer_name",
            "customer_phone",
            "signed_date",
            "start_date",
            "end_date",
            "total_value",
            "deposit_amount",
            "status",
            "status_display",
            "created_at",
        ]
        read_only_fields = fields


class SignDateField(serializers.DateField):
    """Expose the stored signing datetime as a plain date."""

    def to_representation(self, value):
        return super().to_representation(timezone.localdate(value))

    def to_internal_value(self, value):
        day = super().to_internal_value(value)
        return timezone.make_aware(datetime.combine(day, SIGN_TIME))


class AdminRentalContractSerializer(serializers.ModelSerializer):
    """Full contract, including the lessee's identity details: for admins only."""

    contract_code = serializers.CharField(
        max_length=50,
        required=False,
        allow_blank=True,
    )
    content = DocumentField()
    header = _header_field()
    footer = _footer_field()
    lessee_info = LesseeInfoSerializer(required=False)
    signed_date = SignDateField(required=False, allow_null=True)
    order_code = serializers.CharField(source="rental_order.order_code", read_only=True)
    customer_name = serializers.CharField(source="rental_order.recipient_name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = RentalContract
        fields = [
            "id",
            "rental_order",
            "order_code",
            "customer_name",
            "contract_code",
            "signed_date",
            "start_date",
            "end_date",
            "total_value",
            "deposit_amount",
            "status",
            "status_display",
            "content",
            "header",
            "footer",
            "repeat_header",
            "repeat_footer",
            "lessee_info",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
        extra_kwargs = {
            # Đơn đã có hợp đồng được báo lỗi rõ ràng trong create_contract.
            "rental_order": {"validators": []},
            "total_value": {"min_value": 0},
            "deposit_amount": {"min_value": 0},
        }

    def validate_rental_order(self, value):
        if self.instance and self.instance.rental_order_id != value.pk:
            raise serializers.ValidationError(ORDER_LOCKED_ERROR)
        return value

    def validate_contract_code(self, value):
        code = value.strip()
        others = RentalContract.objects.filter(contract_code=code)
        if self.instance:
            others = others.exclude(pk=self.instance.pk)
        if code and others.exists():
            raise serializers.ValidationError(CONTRACT_CODE_TAKEN_ERROR)
        return code

    def validate_content(self, value):
        if is_blank_document(value):
            raise serializers.ValidationError(DOCUMENT_EMPTY_ERROR)
        return value

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end <= start:
            raise serializers.ValidationError({"end_date": CONTRACT_DATE_ERROR})
        return attrs

    def create(self, validated_data):
        # Hợp đồng mới luôn là dự thảo; ký là một bước riêng.
        validated_data.pop("status", None)
        return create_contract(validated_data)

    def update(self, instance, validated_data):
        return update_contract(instance, validated_data)


class ContractPreviewSerializer(serializers.Serializer):
    """Unsaved form data; everything but the content may still be missing."""

    rental_order = serializers.PrimaryKeyRelatedField(
        queryset=RentalOrder.objects.all(), required=False, allow_null=True, default=None
    )
    contract_code = serializers.CharField(required=False, allow_blank=True, default="")
    signed_date = serializers.DateField(required=False, allow_null=True, default=None)
    start_date = serializers.DateField(required=False, allow_null=True, default=None)
    end_date = serializers.DateField(required=False, allow_null=True, default=None)
    total_value = serializers.DecimalField(
        max_digits=14, decimal_places=2, required=False, allow_null=True, default=None
    )
    deposit_amount = serializers.DecimalField(
        max_digits=14, decimal_places=2, required=False, allow_null=True, default=None
    )
    lessee_info = LesseeInfoSerializer(required=False)
    content = DocumentField()
    header = _header_field()
    footer = _footer_field()
    repeat_header = serializers.BooleanField(required=False, default=True)
    repeat_footer = serializers.BooleanField(required=False, default=True)

    def to_contract_data(self) -> ContractData:
        data = self.validated_data
        return ContractData(
            order=data["rental_order"],
            code=data["contract_code"],
            # Chưa ký thì ghi ngày hôm nay, giống bản hợp đồng khách sẽ xem.
            sign_date=data["signed_date"] or timezone.localdate(),
            start_date=data["start_date"],
            end_date=data["end_date"],
            total_value=data["total_value"],
            deposit_amount=data["deposit_amount"],
            lessee_info=data.get("lessee_info", {}),
        )
