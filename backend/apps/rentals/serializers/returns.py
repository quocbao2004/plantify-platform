from rest_framework import serializers

from apps.rentals.models import DepositSettlement, RentalContract, RentalReturn


class RentalReturnSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default="")

    class Meta:
        model = RentalReturn
        fields = [
            "id",
            "items",
            "notes",
            "status",
            "status_display",
            "confirm_deadline",
            "responded_at",
            "auto_confirmed",
            "dispute_reason",
            "dispute_response",
            "resolved_at",
            "created_by_name",
            "created_at",
        ]
        read_only_fields = fields


class DepositSettlementSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    refund_code = serializers.CharField(source="refund.refund_code", read_only=True, default="")
    refund_status = serializers.CharField(source="refund.status", read_only=True, default="")
    refund_method = serializers.CharField(source="refund.method", read_only=True, default="")
    refund_method_display = serializers.CharField(source="refund.get_method_display", read_only=True, default="")
    refund_processed_at = serializers.DateTimeField(source="refund.processed_at", read_only=True, default=None)
    refund_receipt = serializers.CharField(source="refund.receipt_image", read_only=True, default="")
    refund_notes = serializers.CharField(source="refund.notes", read_only=True, default="")

    class Meta:
        model = DepositSettlement
        fields = [
            "id",
            "deposit_amount",
            "rent_owed",
            "buyout_amount",
            "compensation_amount",
            "fee_amount",
            "refund_amount",
            "amount_due",
            "compensation_lines",
            "status",
            "status_display",
            "refund_due_date",
            "payment_due_date",
            "refund_bank_name",
            "refund_account_number",
            "refund_account_holder",
            "refund_account_updated_at",
            "notes",
            "refund_code",
            "refund_status",
            "refund_method",
            "refund_method_display",
            "refund_processed_at",
            "refund_receipt",
            "refund_notes",
            "completed_at",
            "created_at",
        ]
        read_only_fields = fields


class AdminClosingSerializer(serializers.ModelSerializer):
    """One contract at the end of its rental, for the manager's recall and settlement page."""

    order_code = serializers.CharField(source="rental_order.order_code", read_only=True)
    customer_name = serializers.CharField(source="rental_order.recipient_name", read_only=True)
    customer_phone = serializers.CharField(source="rental_order.recipient_phone", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    return_record = serializers.SerializerMethodField()
    settlement = serializers.SerializerMethodField()
    blockers = serializers.SerializerMethodField()
    buyouts = serializers.SerializerMethodField()
    deposit_amount = serializers.DecimalField(
        source="rental_order.deposit_amount", max_digits=14, decimal_places=2, read_only=True
    )

    class Meta:
        model = RentalContract
        fields = [
            "id",
            "contract_code",
            "order_code",
            "customer_name",
            "customer_phone",
            "end_date",
            "status",
            "status_display",
            "deposit_amount",
            "return_record",
            "settlement",
            "blockers",
            "buyouts",
        ]
        read_only_fields = fields

    def get_buyouts(self, obj) -> list[dict]:
        """Cây khách đã mua lại (BR-22): không thu hồi; phần cấn trừ cọc vào phiếu quyết toán."""
        from apps.rentals.models import RentalBuyout
        from apps.rentals.serializers.buyouts import RentalBuyoutSerializer

        done = obj.buyouts.filter(status=RentalBuyout.Status.COMPLETED)
        return RentalBuyoutSerializer(done, many=True).data

    def get_return_record(self, obj):
        records = sorted(obj.returns.all(), key=lambda record: record.created_at, reverse=True)
        return RentalReturnSerializer(records[0]).data if records else None

    def get_settlement(self, obj):
        settlement = getattr(obj, "settlement", None)
        return DepositSettlementSerializer(settlement).data if settlement else None

    def get_blockers(self, obj):
        from apps.rentals.services.returns import settlement_blockers

        return [] if getattr(obj, "settlement", None) else settlement_blockers(obj)


class RecallItemSerializer(serializers.Serializer):
    asset = serializers.UUIDField()
    condition = serializers.ChoiceField(choices=RentalReturn.Condition.choices)
    photo = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")
    notes = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")


class RecallInputSerializer(serializers.Serializer):
    items = RecallItemSerializer(many=True, allow_empty=False)
    notes = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")


class ReturnDisputeSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=1000)


class ReturnResolveSerializer(serializers.Serializer):
    response = serializers.CharField(max_length=1000)


class SettlementInputSerializer(serializers.Serializer):
    notes = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")


class RefundAccountSerializer(serializers.Serializer):
    bank_name = serializers.CharField(max_length=255)
    account_number = serializers.CharField(max_length=30)
    account_holder = serializers.CharField(max_length=255)


class ManualRefundSerializer(serializers.Serializer):
    receipt_image = serializers.CharField(max_length=1000)
    notes = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
