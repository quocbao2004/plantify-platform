from rest_framework import serializers

from apps.payments.models import Transaction
from apps.rentals.constants import invoices as C
from apps.rentals.models import RentalInvoice
from apps.rentals.services.invoices import days_overdue


class RentalInvoiceSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    days_overdue = serializers.SerializerMethodField()

    class Meta:
        model = RentalInvoice
        fields = [
            "id",
            "invoice_code",
            "period_number",
            "period_start",
            "period_end",
            "amount",
            "issue_date",
            "due_date",
            "status",
            "status_display",
            "days_overdue",
            "reminder_level",
            "paid_at",
            "payment_method",
        ]
        read_only_fields = fields

    def get_days_overdue(self, invoice) -> int:
        return days_overdue(invoice)


class AdminRentalInvoiceSerializer(RentalInvoiceSerializer):
    contract_id = serializers.UUIDField(source="contract.id", read_only=True)
    contract_code = serializers.CharField(source="contract.contract_code", read_only=True)
    customer_name = serializers.CharField(source="contract.rental_order.recipient_name", read_only=True)
    customer_phone = serializers.CharField(source="contract.rental_order.recipient_phone", read_only=True)
    care_suspended_at = serializers.DateTimeField(source="contract.care_suspended_at", read_only=True)
    terminated_for_debt_at = serializers.DateTimeField(source="contract.terminated_for_debt_at", read_only=True)
    needs_call = serializers.SerializerMethodField()

    class Meta(RentalInvoiceSerializer.Meta):
        fields = RentalInvoiceSerializer.Meta.fields + [
            "contract_id",
            "contract_code",
            "customer_name",
            "customer_phone",
            "care_suspended_at",
            "terminated_for_debt_at",
            "needs_call",
            "payment_note",
        ]
        read_only_fields = fields

    def get_needs_call(self, invoice) -> bool:
        """BR-13 (+3 ngày): nhắc lần 2 kèm gọi điện cho khách."""
        return days_overdue(invoice) >= C.SECOND_REMINDER_DAYS


class RecordInvoicePaymentSerializer(serializers.Serializer):
    method = serializers.ChoiceField(
        choices=[Transaction.PaymentMethod.BANK_TRANSFER, Transaction.PaymentMethod.CASH]
    )
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=255)
