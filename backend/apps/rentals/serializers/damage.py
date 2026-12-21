from rest_framework import serializers

from apps.rentals.models import PlantDamageReport


class PlantDamageReportSerializer(serializers.ModelSerializer):
    contract_code = serializers.CharField(source="contract.contract_code", read_only=True)
    order_code = serializers.CharField(source="contract.rental_order.order_code", read_only=True)
    customer_name = serializers.CharField(source="contract.rental_order.recipient_name", read_only=True)
    customer_phone = serializers.CharField(source="contract.rental_order.recipient_phone", read_only=True)
    delivery_address = serializers.CharField(source="contract.rental_order.delivery_address", read_only=True)
    asset_code = serializers.CharField(source="asset.asset_code", read_only=True)
    plant_name = serializers.CharField(source="asset.plant_detail.plant.name", read_only=True)
    size = serializers.CharField(source="asset.plant_detail.size", read_only=True)
    source_task_code = serializers.CharField(source="source_task.task_code", read_only=True, default="")
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    cause_display = serializers.CharField(source="get_cause_display", read_only=True)
    severity_display = serializers.CharField(source="get_severity_display", read_only=True)
    compensation_status_display = serializers.CharField(source="get_compensation_status_display", read_only=True)
    replacement_asset_code = serializers.CharField(source="replacement_asset.asset_code", read_only=True, default="")
    replacement_date = serializers.DateTimeField(
        source="replacement_shipment.scheduled_date", read_only=True, default=None
    )
    replacement_status_display = serializers.CharField(
        source="replacement_shipment.get_status_display", read_only=True, default=""
    )

    class Meta:
        model = PlantDamageReport
        fields = [
            "id",
            "contract",
            "contract_code",
            "order_code",
            "customer_name",
            "customer_phone",
            "delivery_address",
            "asset",
            "asset_code",
            "plant_name",
            "size",
            "source_task_code",
            "evidence_photo",
            "staff_notes",
            "status",
            "status_display",
            "cause",
            "cause_display",
            "severity",
            "at_return",
            "severity_display",
            "assessment_notes",
            "assessed_at",
            "reference_price",
            "compensation_amount",
            "compensation_status",
            "compensation_status_display",
            "complaint_deadline",
            "complaint",
            "complained_at",
            "complaint_response",
            "complaint_resolved_at",
            "replacement_asset_code",
            "replacement_date",
            "replacement_status_display",
            "replaced_at",
            "created_at",
        ]
        read_only_fields = fields


class AssessDamageInputSerializer(serializers.Serializer):
    # Bỏ trống khi nhân viên đã đánh giá tại chỗ.
    cause = serializers.ChoiceField(choices=PlantDamageReport.Cause.choices, required=False, allow_blank=True, default="")
    severity = serializers.ChoiceField(
        choices=PlantDamageReport.Severity.choices, required=False, allow_blank=True, default=""
    )
    notes = serializers.CharField(required=False, allow_blank=True, default="", max_length=2000)
    # Không duyệt đổi cây: đóng biên bản, chỉ tính bồi thường nếu do khách.
    approve = serializers.BooleanField(required=False, default=True)
    replacement_asset = serializers.UUIDField(required=False, allow_null=True, default=None)
    delivery_date = serializers.DateField(required=False, allow_null=True, default=None)


class ComplaintInputSerializer(serializers.Serializer):
    text = serializers.CharField(max_length=1000)


class ResolveComplaintInputSerializer(serializers.Serializer):
    waive = serializers.BooleanField()
    response = serializers.CharField(required=False, allow_blank=True, default="", max_length=1000)


class ReplacementDoneInputSerializer(serializers.Serializer):
    photo = serializers.CharField(allow_blank=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="", max_length=1000)
