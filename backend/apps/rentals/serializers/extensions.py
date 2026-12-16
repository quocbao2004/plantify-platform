from rest_framework import serializers

from apps.rentals.constants.extensions import EXTENSION_MONTHS
from apps.rentals.models import RentalExtension


class RentalExtensionSerializer(serializers.ModelSerializer):
    contract_code = serializers.CharField(source="contract.contract_code", read_only=True)
    customer_name = serializers.CharField(source="contract.rental_order.recipient_name", read_only=True)
    customer_phone = serializers.CharField(source="contract.rental_order.recipient_phone", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = RentalExtension
        fields = [
            "id",
            "contract",
            "contract_code",
            "customer_name",
            "customer_phone",
            "months",
            "previous_end_date",
            "new_end_date",
            "amount",
            "customer_note",
            "status",
            "status_display",
            "reviewed_at",
            "reject_reason",
            "paid_at",
            "created_at",
        ]
        read_only_fields = fields


class RequestExtensionInputSerializer(serializers.Serializer):
    months = serializers.ChoiceField(choices=EXTENSION_MONTHS)
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=1000)


class RejectExtensionInputSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=1000)
