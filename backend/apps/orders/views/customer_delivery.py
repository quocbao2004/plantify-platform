"""Customer actions for delivery history."""
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.notifications.models import Notification
from apps.notifications.services import admin_users
from apps.orders.models import PurchaseOrder
from apps.payments.models import Transaction
from apps.rentals.models import RentalOrder, ShipPlants


class DeliverySupportInput(serializers.Serializer):
    description = serializers.CharField(min_length=5, max_length=1000, trim_whitespace=True)


class DeliverySupportView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk, order_kind):
        model = RentalOrder if order_kind == "rental" else PurchaseOrder
        order = get_object_or_404(model, pk=pk, user=request.user)
        data = DeliverySupportInput(data=request.data)
        data.is_valid(raise_exception=True)
        admins = list(admin_users())
        if not admins:
            return Response({"error": {"message": "Hiện chưa thể gửi yêu cầu hỗ trợ."}},
                            status=status.HTTP_503_SERVICE_UNAVAILABLE)
        Notification.objects.bulk_create([
            Notification(
                user=admin, kind="DELIVERY_SUPPORT",
                title=f"Yêu cầu hỗ trợ giao hàng · {order.order_code}",
                body=f"{request.user.full_name}: {data.validated_data['description']}",
                link="/admin/rentals" if order_kind == "rental" else "/admin/orders",
            ) for admin in admins
        ])
        return Response({"success": True}, status=status.HTTP_201_CREATED)


class PurchaseDeliveryConfirmView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        order = get_object_or_404(PurchaseOrder.objects.select_for_update(), pk=pk, user=request.user)
        shipment = ShipPlants.objects.select_for_update().filter(
            purchase_order=order, ship_type=ShipPlants.ShipType.PURCHASE,
            status=ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM,
        ).first()
        if order.status != PurchaseOrder.OrderStatus.DELIVERING or shipment is None:
            return Response({"error": {"message": "Đơn hàng chưa sẵn sàng để xác nhận nhận hàng."}},
                            status=status.HTTP_409_CONFLICT)
        shipment.status = ShipPlants.ShipStatus.DELIVERED
        shipment.confirmed_date = timezone.now()
        shipment.save(update_fields=["status", "confirmed_date", "updated_at"])
        order.status = PurchaseOrder.OrderStatus.COMPLETED
        order.save(update_fields=["status", "updated_at"])
        order.transactions.filter(
            transaction_type=Transaction.TransactionType.PURCHASE,
            payment_method=Transaction.PaymentMethod.CASH,
        ).exclude(status=Transaction.TransactionStatus.SUCCESS).update(status=Transaction.TransactionStatus.SUCCESS)
        return Response({"success": True})
