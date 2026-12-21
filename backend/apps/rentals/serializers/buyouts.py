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


class AdminRentalBuyoutSerializer(RentalBuyoutSerializer):
    """Thêm hợp đồng và khách để admin xem danh sách mua lại."""

    contract_id = serializers.UUIDField(source="contract.id", read_only=True)
    contract_code = serializers.CharField(source="contract.contract_code", read_only=True)
    order_code = serializers.CharField(source="contract.rental_order.order_code", read_only=True)
    customer_name = serializers.SerializerMethodField()
    customer_email = serializers.EmailField(source="contract.rental_order.user.email", read_only=True)
    customer_phone = serializers.CharField(source="contract.rental_order.recipient_phone", read_only=True)

    class Meta(RentalBuyoutSerializer.Meta):
        fields = RentalBuyoutSerializer.Meta.fields + [
            "contract_id",
            "contract_code",
            "order_code",
            "customer_name",
            "customer_email",
            "customer_phone",
        ]
        read_only_fields = fields

    def get_customer_name(self, obj) -> str:
        order = obj.contract.rental_order
        return order.user.full_name or order.recipient_name


class RequestBuyoutSerializer(serializers.Serializer):
    assets = serializers.ListField(child=serializers.UUIDField(), allow_empty=False)
    payment_choice = serializers.ChoiceField(choices=RentalBuyout.PaymentChoice.choices)
