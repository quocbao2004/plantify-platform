from django.shortcuts import get_object_or_404
from rest_framework import permissions
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.rentals.constants.orders import REJECT_REASON_REQUIRED_ERROR
from apps.rentals.models import RentalOrder
from apps.rentals.permissions import is_rental_admin
from apps.rentals.serializers.requests import (
    CancelRentalOrderSerializer,
    RentalQuoteInputSerializer,
    RentalQuoteSerializer,
    RentalRequestPreviewSerializer,
)
from apps.rentals.services.rental_requests import (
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
        quote = quote_rental(data["items"], data["start_date"], data["end_date"], data["payment_plan"])
        return Response(RentalQuoteSerializer(quote).data)


class RentalRequestPreviewView(APIView):
    """Contract filled with the customer's unsaved request."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = RentalRequestPreviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(preview_request_contract(serializer.validated_data))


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
