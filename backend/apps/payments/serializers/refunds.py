from rest_framework import serializers

from apps.payments.models import Refund
from apps.payments.services.refunds import refund_note


def refund_summary(refund: Refund | None) -> dict | None:
    return refund and {
        "refund_code": refund.refund_code,
        "amount": str(refund.amount),
        "status": refund.status,
        "status_display": refund.get_status_display(),
        "message": refund_note(refund),
        "method": refund.method,
        "method_display": refund.get_method_display(),
        "processed_at": refund.processed_at,
        "receipt_image": refund.receipt_image,
        "notes": refund.notes,
        "bank_name": refund.bank_name,
        "account_number": refund.account_number,
        "account_holder": refund.account_holder,
    }


class RefundActionSerializer(serializers.Serializer):
    """Dữ liệu kèm theo một bước hoàn tiền; bước nào không cần thì bỏ trống."""

    receipt_image = serializers.CharField(required=False, allow_blank=True, default="", max_length=1000)
    notes = serializers.CharField(required=False, allow_blank=True, default="", max_length=500)


class RefundAccountSerializer(serializers.Serializer):
    bank_name = serializers.CharField(max_length=255)
    account_number = serializers.CharField(max_length=30)
    account_holder = serializers.CharField(max_length=255)
