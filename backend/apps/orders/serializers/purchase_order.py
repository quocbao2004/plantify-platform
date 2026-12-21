from rest_framework import serializers
from django.utils import timezone
from apps.orders.models import PurchaseOrder, PurchaseOrderDetail
from apps.catalog.serializers import PlantsDetailSerializer
from apps.payments.models import Transaction
from apps.payments.providers.vnpay import vnpay_enabled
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
        try:
            if hasattr(obj, "plant_detail") and obj.plant_detail:
                media = (
                    obj.plant_detail.media.filter(is_primary=True).first()
                    or obj.plant_detail.media.first()
                )
                return media.file_url if media else None
        except Exception:
            pass
        return None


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
            "notes",
            "items_count",
            "details",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "order_code", "created_at", "updated_at"]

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
