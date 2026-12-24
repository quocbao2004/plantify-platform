from rest_framework import serializers
from django.utils import timezone
from apps.orders.models import PurchaseOrder, PurchaseOrderDetail, ReturnRequest
from apps.orders.services.cancel_request import cancel_refund
from apps.catalog.serializers import PlantsDetailSerializer
from apps.catalog.serializers.plants import primary_media_url
from apps.payments.models import Transaction
from apps.payments.providers.vnpay import vnpay_enabled
from apps.payments.serializers.refunds import refund_summary
from apps.payments.services.vnpay import purchase_deadline, purchase_payment
from apps.rentals.serializers.shipment_history import shipment_history


class PurchaseOrderDetailSerializer(serializers.ModelSerializer):
    plant_detail_info = PlantsDetailSerializer(source="plant_detail", read_only=True)
    plant_name = serializers.CharField(source="plant_detail.plant.name", read_only=True, default="")
    plant_sku = serializers.CharField(source="plant_detail.sku", read_only=True, default="")
    plant_size = serializers.CharField(source="plant_detail.size", read_only=True, default="")
    primary_image = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseOrderDetail
        fields = [
            "id",
            "purchase_order",
            "plant_detail",
            "plant_name",
            "plant_sku",
            "plant_size",
            "primary_image",
            "plant_detail_info",
            "quantity",
            "unit_price",
            "total_price",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def get_primary_image(self, obj):
        return primary_media_url(obj.plant_detail)


class PurchaseOrderSerializer(serializers.ModelSerializer):
    details = PurchaseOrderDetailSerializer(many=True, read_only=True)
    user_email = serializers.CharField(source="user.email", read_only=True)
    user_name = serializers.CharField(source="user.full_name", read_only=True, default="")
    user_phone = serializers.CharField(source="user.phone", read_only=True, default="")
    items_count = serializers.SerializerMethodField()
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    payment = serializers.SerializerMethodField()
    shipper_name = serializers.SerializerMethodField()
    shipper_phone = serializers.SerializerMethodField()
    delivery_history = serializers.SerializerMethodField()
    cancel_request = serializers.SerializerMethodField()
    can_request_cancel = serializers.SerializerMethodField()

    def get_payment(self, order):
        payment = purchase_payment(order)
        if payment is None:
            return None
        unpaid_vnpay = (
            payment.payment_method == Transaction.PaymentMethod.VNPAY
            and payment.status != Transaction.TransactionStatus.SUCCESS
        )
        expired = purchase_deadline(order) <= timezone.now()
        return {
            "method": payment.payment_method,
            "status": payment.status,
            # Lượt trước bị hủy hoặc lỗi thì khách vẫn trả lại được cho tới hạn của đơn.
            "can_resume": (
                unpaid_vnpay and not expired and order.status == PurchaseOrder.OrderStatus.PENDING and vnpay_enabled()
            ),
            "can_switch_to_cod": (
                unpaid_vnpay and not expired and order.status == PurchaseOrder.OrderStatus.PENDING
            ),
            "expired": unpaid_vnpay and payment.status == Transaction.TransactionStatus.PENDING and expired,
        }

    class Meta:
        model = PurchaseOrder
        fields = [
            "id",
            "user",
            "user_email",
            "user_name",
            "user_phone",
            "order_code",
            "total_amount",
            "shipping_fee",
            "payment",
            "status",
            "status_display",
            "shipping_address",
            "recipient_name",
            "recipient_phone",
            "shipper_name",
            "shipper_phone",
            "delivery_history",
            "cancel_request",
            "can_request_cancel",
            "notes",
            "items_count",
            "details",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "order_code", "created_at", "updated_at"]

    def _cancel_request(self, obj):
        """Yêu cầu hủy đơn mới nhất mà khách chưa rút lại."""
        requests = [
            item for item in obj.return_requests.all()
            if item.request_type == ReturnRequest.ReturnType.CANCEL_ORDER
            and item.status != ReturnRequest.ReturnStatus.CANCELLED
        ]
        return max(requests, key=lambda item: item.created_at, default=None)

    def get_cancel_request(self, obj):
        item = self._cancel_request(obj)
        return item and {
            "id": str(item.pk),
            "status": item.status,
            "reason_display": item.get_reason_display(),
            "refund_amount": str(item.refund_amount),
            "admin_notes": item.admin_notes,
            "refund": refund_summary(cancel_refund(item, obj)),
        }

    def get_can_request_cancel(self, obj):
        item = self._cancel_request(obj)
        return (
            obj.checkout_key is not None
            and obj.status in (PurchaseOrder.OrderStatus.PAID, PurchaseOrder.OrderStatus.PROCESSING)
            and (item is None or item.status != ReturnRequest.ReturnStatus.PENDING)
        )

    def get_items_count(self, obj):
        if hasattr(obj, "details"):
            return obj.details.count()
        return 0

    def get_delivery_history(self, obj):
        return shipment_history(obj.ship_tasks.all())

    def _get_active_shipment(self, obj):
        if not hasattr(obj, "ship_tasks"):
            return None
        for task in obj.ship_tasks.all():
            if task.status != "CANCELLED":
                return task
        return None

    def get_shipper_name(self, obj):
        shipment = self._get_active_shipment(obj)
        if shipment and shipment.staff and shipment.staff.user:
            return shipment.staff.user.full_name or ""
        return ""

    def get_shipper_phone(self, obj):
        shipment = self._get_active_shipment(obj)
        if shipment and shipment.staff and shipment.staff.user:
            return shipment.staff.user.phone or ""
        return ""
