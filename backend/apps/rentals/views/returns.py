from rest_framework import generics, permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions.admin import IsAdminOnly
from apps.chat.limits import client_address
from apps.payments.services.rental_payments import start_settlement_payment
from apps.rentals.models import DepositSettlement, RentalContract, RentalReturn, ShipPlants
from apps.rentals.permissions import IsOwnerOfRentalContract
from apps.rentals.permissions.contracts import IsAssignedStaffOrAdmin
from apps.rentals.serializers.returns import (
    AdminClosingSerializer,
    DepositSettlementSerializer,
    ManualRefundSerializer,
    RefundAccountSerializer,
    RecallInputSerializer,
    RentalReturnSerializer,
    ReturnDisputeSerializer,
    ReturnResolveSerializer,
    SettlementInputSerializer,
)
from apps.rentals.services.returns import (
    ask_for_refund_account,
    auto_confirm_returns,
    confirm_return,
    create_return,
    create_settlement,
    dispute_return,
    latest_return,
    refund_manually,
    refund_via_vnpay,
    resolve_return_dispute,
    update_refund_account,
)
from config.exceptions import BusinessRuleError


def _ip(request) -> str:
    address = client_address(request.META)
    return "127.0.0.1" if address == "unknown" else address


class ShipmentRecallView(APIView):
    """The delivery staff takes the plants back and records each one for the customer to confirm."""

    permission_classes = [permissions.IsAuthenticated, IsAssignedStaffOrAdmin]

    def post(self, request, pk):
        shipment = generics.get_object_or_404(ShipPlants.objects.select_related("staff"), pk=pk)
        self.check_object_permissions(request, shipment)
        data = RecallInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        record = create_return(
            shipment, user=request.user, items=data.validated_data["items"], notes=data.validated_data["notes"]
        )
        return Response({"success": True, "data": RentalReturnSerializer(record).data})


class _CustomerContractView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfRentalContract]

    def _contract(self, request, pk) -> RentalContract:
        contract = generics.get_object_or_404(RentalContract.objects.select_related("rental_order"), pk=pk)
        self.check_object_permissions(request, contract)
        return contract


def _closing(contract: RentalContract) -> dict:
    record = latest_return(contract)
    settlement = DepositSettlement.objects.select_related("refund").filter(contract=contract).first()
    recall = (
        ShipPlants.objects.select_related("staff__user")
        .filter(rental_contract=contract, ship_type=ShipPlants.ShipType.RETURN)
        .exclude(status=ShipPlants.ShipStatus.CANCELLED)
        .order_by("-created_at")
        .first()
    )
    return {
        # Chuyến thu hồi: khách biết ngày nào nhân viên tới lấy cây, trước khi có biên bản.
        "recall": {
            "scheduled_date": recall.scheduled_date,
            "status": recall.status,
            "status_display": recall.get_status_display(),
            "staff_name": recall.staff.user.full_name if recall.staff_id else "",
        }
        if recall
        else None,
        "return_record": RentalReturnSerializer(record).data if record else None,
        "settlement": DepositSettlementSerializer(settlement).data if settlement else None,
    }


class ContractClosingView(_CustomerContractView):
    """The customer's recall record and deposit settlement."""

    def get(self, request, pk):
        contract = self._contract(request, pk)
        auto_confirm_returns(contract=contract)
        return Response({"success": True, **_closing(contract)})


class ContractReturnConfirmView(_CustomerContractView):
    def post(self, request, pk):
        contract = self._contract(request, pk)
        confirm_return(contract, ip_address=_ip(request), user_agent=request.META.get("HTTP_USER_AGENT", ""))
        return Response({"success": True, **_closing(contract)})


class ContractReturnDisputeView(_CustomerContractView):
    def post(self, request, pk):
        contract = self._contract(request, pk)
        data = ReturnDisputeSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        dispute_return(contract, reason=data.validated_data["reason"])
        return Response({"success": True, **_closing(contract)})


class ContractRefundAccountView(APIView):
    """The bank account the customer wants the deposit sent to when VNPay cannot refund it.

    Only the customer may give it: staff never type an account in for them.
    """

    permission_classes = [permissions.IsAuthenticated]

    def put(self, request, pk):
        contract = generics.get_object_or_404(
            RentalContract.objects.select_related("rental_order"), pk=pk, rental_order__user=request.user
        )
        data = RefundAccountSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        update_refund_account(contract, **data.validated_data)
        return Response({"success": True, **_closing(contract)})


class ContractSettlementPayView(APIView):
    """VNPay link for what the deposit did not cover."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        contract = generics.get_object_or_404(RentalContract, pk=pk, rental_order__user=request.user)
        return Response({"payment_url": start_settlement_payment(contract, _ip(request))})


class AdminClosingListView(APIView):
    """Contracts whose plants are back: waiting for settlement (open) or settled (done)."""

    permission_classes = [IsAdminOnly]

    def get(self, request):
        auto_confirm_returns()
        queryset = RentalContract.objects.select_related(
            "rental_order", "settlement__refund"
        ).prefetch_related("returns")
        if request.query_params.get("status", "").strip().lower() == "done":
            queryset = queryset.filter(settlement__status=DepositSettlement.Status.COMPLETED).order_by(
                "-settlement__completed_at"
            )
        else:
            queryset = queryset.filter(status=RentalContract.ContractStatus.SETTLING).order_by("end_date")
        return Response({"success": True, "data": AdminClosingSerializer(queryset, many=True).data})


def _admin_row(contract_id) -> dict:
    contract = (
        RentalContract.objects.select_related("rental_order", "settlement__refund")
        .prefetch_related("returns")
        .get(pk=contract_id)
    )
    return AdminClosingSerializer(contract).data


class AdminReturnResolveView(APIView):
    permission_classes = [IsAdminOnly]

    def post(self, request, pk):
        data = ReturnResolveSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        record = resolve_return_dispute(
            generics.get_object_or_404(RentalReturn, pk=pk), user=request.user, response=data.validated_data["response"]
        )
        return Response({"success": True, "data": _admin_row(record.contract_id)})


class AdminSettlementCreateView(APIView):
    permission_classes = [IsAdminOnly]

    def post(self, request, pk):
        data = SettlementInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        contract = generics.get_object_or_404(RentalContract, pk=pk)
        create_settlement(contract, user=request.user, notes=data.validated_data["notes"])
        return Response({"success": True, "data": _admin_row(contract.pk)})


class AdminSettlementVNPayRefundView(APIView):
    permission_classes = [IsAdminOnly]

    def post(self, request, pk):
        settlement = generics.get_object_or_404(DepositSettlement.objects.select_related("contract"), pk=pk)
        try:
            refund_via_vnpay(settlement, user=request.user, ip_address=_ip(request))
        except BusinessRuleError:
            ask_for_refund_account(settlement)
            raise
        return Response({"success": True, "data": _admin_row(settlement.contract_id)})


class AdminSettlementManualRefundView(APIView):
    permission_classes = [IsAdminOnly]

    def post(self, request, pk):
        data = ManualRefundSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        settlement = generics.get_object_or_404(DepositSettlement.objects.select_related("contract"), pk=pk)
        refund_manually(settlement, user=request.user, **data.validated_data)
        return Response({"success": True, "data": _admin_row(settlement.contract_id)})
