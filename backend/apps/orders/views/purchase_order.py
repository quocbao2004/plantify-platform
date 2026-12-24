from django.db import transaction
from django.db.models import Prefetch, Q
from django.shortcuts import get_object_or_404
from django.utils.dateparse import parse_date
from rest_framework import generics, permissions, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.catalog.querysets import variants_with_asset_counts
from apps.orders.constants import CANCEL_ORDER_ONLY_PENDING_ERROR
from apps.orders.constants.returns import CANCEL_REQUEST_PENDING_ERROR
from apps.orders.models import PurchaseOrder, PurchaseOrderDetail
from apps.orders.serializers import PurchaseOrderDetailSerializer, PurchaseOrderSerializer
from apps.orders.services.checkout import update_order_status
from apps.payments.models import Transaction
from apps.payments.services.vnpay import expire_unpaid_purchase_orders, switch_purchase_order_to_cod
from config.exceptions import ConflictError


def plant_details_prefetch(lookup):
    """Biến thể cây của dòng đơn, kèm tên cây, ảnh và số cây vật lý trong 1 lượt."""
    return Prefetch(
        lookup,
        queryset=variants_with_asset_counts().select_related("plant").prefetch_related("media"),
    )


def order_queryset():
    return PurchaseOrder.objects.select_related("user").prefetch_related(
        plant_details_prefetch("details__plant_detail"), "transactions__refunds",
        "ship_tasks__staff__user", "ship_tasks__events", "return_requests",
    )


class ExpireUnpaidVnpayOrdersMixin:
    """Show VNPay orders past their payment time as cancelled even when the scheduled command has not run yet."""

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method in permissions.SAFE_METHODS:
            expire_unpaid_purchase_orders()


class PurchaseOrderListCreateView(ExpireUnpaidVnpayOrdersMixin, generics.ListAPIView):
    serializer_class = PurchaseOrderSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ["checkout_key"]
    ordering_fields = ["created_at", "updated_at", "total_amount", "order_code", "status"]
    ordering = ["-created_at", "-id"]

    def get_queryset(self):
        user = self.request.user
        params = self.request.query_params
        payment_ref = params.get("payment_ref")
        queryset = order_queryset()
        if not user.is_staff or params.get("mine") == "true" or params.get("checkout_key") or payment_ref:
            queryset = queryset.filter(user=user)
        if payment_ref:
            queryset = queryset.filter(
                transactions__transaction_code=payment_ref, transactions__payment_method=Transaction.PaymentMethod.VNPAY,
            )

        search = params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(order_code__icontains=search)
                | Q(recipient_name__icontains=search)
                | Q(recipient_phone__icontains=search)
                | Q(user__email__icontains=search)
                | Q(user__full_name__icontains=search)
                | Q(shipping_address__icontains=search)
            )

        order_status = params.get("status", "").strip().upper()
        if order_status and order_status != "ALL":
            # Nhận nhiều trạng thái cách nhau bằng dấu phẩy, ví dụ PAID,PROCESSING.
            queryset = queryset.filter(status__in=order_status.split(","))

        date_from = parse_date(params.get("date_from", "").strip())
        if date_from is not None:
            queryset = queryset.filter(created_at__date__gte=date_from)

        date_to = parse_date(params.get("date_to", "").strip())
        if date_to is not None:
            queryset = queryset.filter(created_at__date__lte=date_to)
        return queryset


class PurchaseOrderDetailView(ExpireUnpaidVnpayOrdersMixin, generics.RetrieveUpdateAPIView):
    serializer_class = PurchaseOrderSerializer

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        return [permissions.IsAdminUser()]

    def get_queryset(self):
        queryset = order_queryset()
        if self.request.user.is_staff:
            return queryset
        return queryset.filter(user=self.request.user)

    @transaction.atomic
    def perform_update(self, serializer):
        order = PurchaseOrder.objects.select_for_update().get(pk=serializer.instance.pk)
        serializer.instance = order
        new_status = serializer.validated_data.get("status", order.status)
        if order.checkout_key is not None:
            if set(serializer.validated_data) - {"status", "notes"}:
                raise serializers.ValidationError("Chỉ có thể cập nhật trạng thái và ghi chú của đơn checkout.")
            if new_status == PurchaseOrder.OrderStatus.DELIVERING and order.has_pending_cancel_request():
                raise ConflictError(CANCEL_REQUEST_PENDING_ERROR)
            if new_status != order.status and not update_order_status(order.pk, new_status):
                raise ConflictError("Không thể chuyển đơn sang trạng thái này.")
        serializer.save()
        if order.checkout_key is None and new_status == PurchaseOrder.OrderStatus.DELIVERING:
            from apps.orders.services.shipment import ensure_shipment_for_purchase_order

            ensure_shipment_for_purchase_order(order)
        if order.checkout_key is None and new_status == PurchaseOrder.OrderStatus.COMPLETED:
            from apps.orders.services.shipment import complete_shipments_for_purchase_order

            complete_shipments_for_purchase_order(order)


class PurchaseOrderDetailItemListCreateView(generics.ListAPIView):
    serializer_class = PurchaseOrderDetailSerializer
    permission_classes = [permissions.IsAuthenticated]
    queryset = PurchaseOrderDetail.objects.select_related("purchase_order").prefetch_related(
        plant_details_prefetch("plant_detail"),
    )

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.user.is_staff:
            return queryset
        return queryset.filter(purchase_order__user=self.request.user)


class CustomerCancelOrderView(APIView):
    """Khách hủy đơn COD của chính mình khi cửa hàng chưa bắt đầu xử lý."""

    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        order = get_object_or_404(PurchaseOrder.objects.select_for_update(), pk=pk, user=request.user)
        if (
            order.checkout_key is None
            or order.status != PurchaseOrder.OrderStatus.PENDING
            or not update_order_status(order.pk, PurchaseOrder.OrderStatus.CANCELLED)
        ):
            raise ConflictError(CANCEL_ORDER_ONLY_PENDING_ERROR)
        return Response(PurchaseOrderSerializer(order_queryset().get(pk=order.pk)).data)


class CustomerSwitchToCodView(APIView):
    """Khách chuyển đơn mua VNPay chưa thanh toán sang trả tiền mặt khi nhận hàng (COD)."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        order = get_object_or_404(PurchaseOrder, pk=pk, user=request.user)
        switch_purchase_order_to_cod(order)
        return Response(PurchaseOrderSerializer(order_queryset().get(pk=order.pk)).data)
