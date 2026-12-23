from datetime import timedelta

from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions.admin import IsAdminOnly
from apps.chat.limits import client_address
from apps.payments.services.rental_payments import start_extension_payment
from apps.rentals.constants.extensions import EXTENSION_MONTHS
from apps.rentals.models import RentalContract, RentalExtension
from apps.rentals.permissions import IsOwnerOfRentalContract
from apps.rentals.serializers.extensions import (
    RejectExtensionInputSerializer,
    RentalExtensionSerializer,
    ExtensionQuoteInput,
    RequestExtensionInputSerializer,
)
from apps.rentals.services.extensions import (
    approve_extension,
    expire_extensions,
    extension_amount,
    extension_period_quote,
    reject_extension,
    request_deadline,
    request_extension,
)


def _extensions():
    return RentalExtension.objects.select_related("contract__rental_order")


class ContractExtensionsView(APIView):
    """The customer's end of term: deadline to ask, price of each option, and their requests."""
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfRentalContract]

    def _contract(self, request, pk):
        contract = generics.get_object_or_404(
            RentalContract.objects.select_related("rental_order").prefetch_related("rental_order__details"), pk=pk
        )
        self.check_object_permissions(request, contract)
        return contract

    def get(self, request, pk):
        contract = self._contract(request, pk)
        if "start_date" in request.query_params or "end_date" in request.query_params:
            dates = ExtensionQuoteInput(data=request.query_params)
            dates.is_valid(raise_exception=True)
            return Response(extension_period_quote(contract, **dates.validated_data))
        expire_extensions()
        return Response(
            {
                "success": True,
                "end_date": contract.end_date,
                "earliest_start_date": contract.end_date + timedelta(days=1),
                "request_deadline": request_deadline(contract),
                "options": [
                    {"months": months, "amount": extension_amount(contract, months)} for months in EXTENSION_MONTHS
                ],
                "data": RentalExtensionSerializer(_extensions().filter(contract=contract), many=True).data,
            }
        )

    def post(self, request, pk):
        contract = self._contract(request, pk)
        input_ser = RequestExtensionInputSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        extension = request_extension(contract, **input_ser.validated_data)
        return Response(
            {"success": True, "data": RentalExtensionSerializer(extension).data}, status=status.HTTP_201_CREATED
        )


class ContractExtensionPayView(APIView):
    """VNPay link for the approved extension of the customer's own contract."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        contract = generics.get_object_or_404(RentalContract, pk=pk, rental_order__user=request.user)
        address = client_address(request.META)
        url = start_extension_payment(contract, "127.0.0.1" if address == "unknown" else address)
        return Response({"payment_url": url})


class AdminExtensionListView(APIView):
    permission_classes = [IsAdminOnly]

    def get(self, request):
        expire_extensions()
        queryset = _extensions()
        tab = request.query_params.get("status", "").strip().upper()
        if tab in RentalExtension.Status.values:
            queryset = queryset.filter(status=tab)
        return Response({"success": True, "data": RentalExtensionSerializer(queryset, many=True).data})


class AdminExtensionApproveView(APIView):
    permission_classes = [IsAdminOnly]

    def post(self, request, pk):
        extension = approve_extension(generics.get_object_or_404(RentalExtension, pk=pk), user=request.user)
        return Response({"success": True, "data": RentalExtensionSerializer(extension).data})


class AdminExtensionRejectView(APIView):
    permission_classes = [IsAdminOnly]

    def post(self, request, pk):
        input_ser = RejectExtensionInputSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        extension = reject_extension(
            generics.get_object_or_404(RentalExtension, pk=pk),
            user=request.user,
            reason=input_ser.validated_data["reason"],
        )
        return Response({"success": True, "data": RentalExtensionSerializer(extension).data})
