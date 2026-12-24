from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.rentals.constants.orders import REJECT_REASON_REQUIRED_ERROR
from apps.rentals.models import RentalOrder
from apps.rentals.permissions import IsRentalAdmin, is_rental_admin
from apps.rentals.serializers.requests import (
    AssetChoiceSerializer,
    AssignAssetsInputSerializer,
    CompleteRefundSerializer,
    FailedDeliveryInputSerializer,
    HandoverInputSerializer,
    HandoverRejectSerializer,
    CancelRentalOrderSerializer,
    RentalQuoteInputSerializer,
    RentalQuoteSerializer,
    RentalRequestPreviewSerializer,
    SurveyNotesSerializer,
)
from apps.chat.limits import client_address
from apps.payments.services.rental_payments import start_rental_payment
from apps.rentals.constants.delivery_failure import REDELIVERY_FEE
from apps.rentals.models import ShipPlants
from apps.rentals.permissions.contracts import IsAssignedStaffOrAdmin
from apps.rentals.services.asset_assignment import assign_assets, assignable_assets
from apps.rentals.services.delivery_failure import (
    complete_refund,
    latest_delivery_date,
    pays_redelivery_fee,
    report_failed_delivery,
)
from apps.rentals.services.first_payment import choose_cod
from apps.rentals.services.handover import confirm_handover, create_handover, reject_handover
from apps.rentals.services.rental_requests import (
    approve_rental_order,
    cancel_rental_order,
    preview_request_contract,
    quote_rental,
)


class RentalQuoteView(APIView):
    """Price a rental before the customer sends it."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = RentalQuoteInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        quote = quote_rental(
            data["items"],
            data["start_date"],
            data["end_date"],
            data["payment_plan"],
            delivery_district=data.get("delivery_district", ""),
        )
        return Response(RentalQuoteSerializer(quote).data)


class RentalRequestPreviewView(APIView):
    """Contract filled with the customer's unsaved request."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = RentalRequestPreviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(preview_request_contract(serializer.validated_data))


class RentalOrderSurveyView(generics.UpdateAPIView):
    """Internal notes about the place the plants will stand in."""

    permission_classes = [IsRentalAdmin]
    queryset = RentalOrder.objects.all()
    serializer_class = SurveyNotesSerializer
    http_method_names = ["patch", "options"]


class RentalOrderApproveView(APIView):
    permission_classes = [IsRentalAdmin]

    def post(self, request, pk):
        contract = approve_rental_order(get_object_or_404(RentalOrder, pk=pk))
        return Response({
            "id": contract.rental_order_id,
            "status": contract.rental_order.status,
            "contract": contract.pk,
        })


class RentalOrderAssetsView(APIView):
    """The warehouse picks real plants for a paid order and books the delivery."""

    permission_classes = [IsRentalAdmin]

    def get(self, request, pk):
        order = get_object_or_404(RentalOrder, pk=pk)
        return Response({
            "latest_delivery_date": latest_delivery_date(order),
            "redelivery_fee": str(REDELIVERY_FEE) if pays_redelivery_fee(order) else "0",
            "lines": [
                {
                    "detail": str(line.pk),
                    "plant_name": line.plant_detail.plant.name,
                    "plant_size": line.plant_detail.size,
                    "quantity": line.quantity,
                    "picked": AssetChoiceSerializer(picked, many=True).data,
                    "free": AssetChoiceSerializer(free, many=True).data,
                }
                for line, picked, free in assignable_assets(order).values()
            ],
        })

    def post(self, request, pk):
        data = AssignAssetsInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        shipment = assign_assets(
            get_object_or_404(RentalOrder, pk=pk),
            asset_ids=data.validated_data["assets"],
            delivery_date=data.validated_data["delivery_date"],
            slot=data.validated_data["slot"],
        )
        return Response({"ship_code": shipment.ship_code, "scheduled_date": shipment.scheduled_date})


class ShipmentHandoverView(APIView):
    """The delivery staff records each plant at the customer's place for the customer to confirm."""

    permission_classes = [permissions.IsAuthenticated, IsAssignedStaffOrAdmin]

    def post(self, request, pk):
        shipment = get_object_or_404(ShipPlants.objects.select_related("staff"), pk=pk)
        self.check_object_permissions(request, shipment)
        data = HandoverInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        handover = create_handover(
            shipment,
            user=request.user,
            photos=data.validated_data["photos"],
            photo=data.validated_data["photo"],
            notes=data.validated_data["notes"],
        )
        return Response({"id": handover.pk, "status": handover.status})


class ShipmentFailedView(APIView):
    """The delivery staff could not hand the plants over (BR-25)."""

    permission_classes = [permissions.IsAuthenticated, IsAssignedStaffOrAdmin]

    def post(self, request, pk):
        shipment = get_object_or_404(ShipPlants.objects.select_related("staff"), pk=pk)
        self.check_object_permissions(request, shipment)
        data = FailedDeliveryInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        order = report_failed_delivery(shipment, user=request.user, **data.validated_data)
        return Response({"id": order.pk, "status": order.status, "failed_deliveries": order.failed_deliveries})


class RentalOrderRefundCompleteView(APIView):
    """The admin records that the refund of an undelivered order was paid back."""

    permission_classes = [IsRentalAdmin]

    def post(self, request, pk):
        data = CompleteRefundSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        refund = complete_refund(
            get_object_or_404(RentalOrder, pk=pk), user=request.user, notes=data.validated_data["notes"]
        )
        return Response({"refund_code": refund.refund_code, "status": refund.status})


class RentalOrderHandoverConfirmView(APIView):
    """The customer confirms the plants arrived in the recorded condition."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        address = client_address(request.META)
        order = confirm_handover(
            get_object_or_404(RentalOrder, pk=pk, user=request.user),
            ip_address=None if address == "unknown" else address,
            user_agent=request.META.get("HTTP_USER_AGENT", ""),
        )
        return Response({"id": order.pk, "status": order.status})


class RentalOrderHandoverRejectView(APIView):
    """The customer does not accept the plants' condition."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        data = HandoverRejectSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        order = reject_handover(
            get_object_or_404(RentalOrder, pk=pk, user=request.user), reason=data.validated_data["reason"]
        )
        return Response({"id": order.pk, "status": order.status})


class RentalOrderPayView(APIView):
    """VNPay link for the first payment of the customer's own signed order."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        order = get_object_or_404(RentalOrder, pk=pk, user=request.user)
        address = client_address(request.META)
        url = start_rental_payment(order, "127.0.0.1" if address == "unknown" else address)
        return Response({"payment_url": url})


class RentalOrderCodView(APIView):
    """Khách chọn trả lần đầu bằng tiền mặt khi nhận cây thay vì VNPay."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        order = choose_cod(get_object_or_404(RentalOrder, pk=pk, user=request.user))
        return Response({"success": True, "status": order.status})


class RentalOrderCancelView(APIView):
    """The customer withdraws a request, or an admin turns it down with a reason."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        is_admin = is_rental_admin(request.user)
        orders = RentalOrder.objects.all() if is_admin else RentalOrder.objects.filter(user=request.user)
        order = get_object_or_404(orders, pk=pk)
        serializer = CancelRentalOrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data["reason"]
        if order.user_id != request.user.id and not reason:
            raise ValidationError({"reason": REJECT_REASON_REQUIRED_ERROR})
        order = cancel_rental_order(order, reason)
        return Response({"id": order.id, "status": order.status, "cancel_reason": order.cancel_reason})


class CustomerOverviewView(APIView):
    """Trang tổng quan của khách: việc cần làm (ký, trả tiền, xác nhận...) và các con số tiền."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from apps.rentals.services.customer_overview import customer_overview

        return Response({"success": True, "data": customer_overview(request.user)})


class RentalPaymentScheduleView(APIView):
    """Lịch thanh toán của một đơn thuê của khách: lần đầu, các kỳ tháng, gia hạn, hoàn cọc."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        from apps.rentals.services.payment_schedule import payment_schedule

        order = get_object_or_404(RentalOrder.objects.select_related("contract"), pk=pk, user=request.user)
        return Response({"success": True, "data": payment_schedule(order)})


class AdminInboxView(APIView):
    """Việc đang chờ quản lý ở mọi chặng thuê, xếp theo mức gấp và hạn."""

    permission_classes = [permissions.IsAuthenticated, IsRentalAdmin]

    def get(self, request):
        from apps.rentals.services.admin_inbox import admin_inbox

        return Response({"success": True, "data": admin_inbox()})
