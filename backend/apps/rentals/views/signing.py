from django.shortcuts import get_object_or_404
from rest_framework import permissions, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.chat.limits import client_address
from apps.rentals.constants.signing import SIGNING_CODE_DIGITS
from apps.rentals.models import RentalContract
from apps.rentals.services.first_payment import expire_unpaid_orders
from apps.rentals.services.contract_signing import (
    expire_unsigned_orders,
    send_signing_code,
    sign_contract,
)


class ExpireOverdueOrdersMixin:
    """Show overdue orders as cancelled even when the scheduled command has not run yet."""

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method in permissions.SAFE_METHODS:
            expire_unsigned_orders()
            expire_unpaid_orders()


class SigningCodeInputSerializer(serializers.Serializer):
    version = serializers.CharField(max_length=64)


class SignContractInputSerializer(serializers.Serializer):
    code = serializers.RegexField(
        rf"^[0-9]{{{SIGNING_CODE_DIGITS}}}$",
        error_messages={"invalid": f"Mã xác nhận gồm {SIGNING_CODE_DIGITS} chữ số."},
    )


class _OwnContractView(APIView):
    """Only the customer who rents can sign, not even an admin on their behalf."""

    permission_classes = [permissions.IsAuthenticated]

    def own_contract_id(self, pk):
        contracts = RentalContract.objects.filter(rental_order__user=self.request.user)
        return get_object_or_404(contracts, pk=pk).pk


class ContractSigningCodeView(_OwnContractView):
    def post(self, request, pk):
        contract_id = self.own_contract_id(pk)
        serializer = SigningCodeInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        sent = send_signing_code(contract_id, serializer.validated_data["version"])
        return Response({"email": sent.email, "resend_in": sent.resend_in})


class ContractSignView(_OwnContractView):
    def post(self, request, pk):
        contract_id = self.own_contract_id(pk)
        serializer = SignContractInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        address = client_address(request.META)
        contract = sign_contract(
            contract_id,
            serializer.validated_data["code"],
            ip_address=None if address == "unknown" else address,
            user_agent=request.META.get("HTTP_USER_AGENT", ""),
        )
        return Response({"id": contract.pk, "status": contract.status, "signed_date": contract.signed_date})
