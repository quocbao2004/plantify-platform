from rest_framework import serializers

from apps.rentals.models import RentalBuyout


class RentalBuyoutSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    payment_choice_display = serializers.CharField(source="get_payment_choice_display", read_only=True)

    class Meta:
        model = RentalBuyout
        fields = [
            "id",
            "buyout_code",
            "items",
            "amount",
            "payment_choice",
            "payment_choice_display",
            "status",
            "status_display",
            "completed_at",
            "created_at",
        ]
        read_only_fields = fields


class RequestBuyoutSerializer(serializers.Serializer):
    assets = serializers.ListField(child=serializers.UUIDField(), allow_empty=False)
    payment_choice = serializers.ChoiceField(choices=RentalBuyout.PaymentChoice.choices)
