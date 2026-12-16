from rest_framework import generics, permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions.admin import IsAdminOnly
from apps.rentals.models import PlantDamageReport, RentalContract, ShipPlants
from apps.rentals.permissions import IsAssignedStaffOrAdmin, IsOwnerOfRentalContract
from apps.rentals.permissions.contracts import is_rental_admin
from apps.rentals.serializers.damage import (
    AssessDamageInputSerializer,
    ComplaintInputSerializer,
    PlantDamageReportSerializer,
    ReplacementDoneInputSerializer,
    ResolveComplaintInputSerializer,
)
from apps.rentals.services.damage import (
    assess_damage,
    complain,
    complete_replacement,
    replacement_candidates,
    resolve_complaint,
    settle_unchallenged_compensations,
)

Status = PlantDamageReport.Status
Compensation = PlantDamageReport.CompensationStatus


def _reports():
    return PlantDamageReport.objects.select_related(
        "contract__rental_order",
        "asset__plant_detail__plant",
        "source_task",
        "replacement_asset",
        "replacement_shipment",
    )


def _report_data(pk) -> dict:
    return PlantDamageReportSerializer(_reports().get(pk=pk)).data


class AdminDamageReportListView(APIView):
    """Damage reports for the manager: waiting to be judged, being replaced, or contested."""
    permission_classes = [IsAdminOnly]

    def get(self, request):
        settle_unchallenged_compensations()
        queryset = _reports()
        tab = request.query_params.get("status", "").strip().upper()
        if tab in (Status.PENDING_REVIEW, Status.REPLACING, Status.RESOLVED):
            queryset = queryset.filter(status=tab)
        elif tab == Compensation.DISPUTED:
            queryset = queryset.filter(compensation_status=Compensation.DISPUTED)
        return Response({"success": True, "data": PlantDamageReportSerializer(queryset, many=True).data})


class DamageReportCandidatesView(APIView):
    """Plants that can replace the damaged one."""
    permission_classes = [IsAdminOnly]

    def get(self, request, pk):
        report = generics.get_object_or_404(_reports(), pk=pk)
        data = [
            {"id": str(asset.pk), "asset_code": asset.asset_code, "health": asset.get_health_condition_display()}
            for asset in replacement_candidates(report)
        ]
        return Response({"success": True, "data": data})


class DamageReportAssessView(APIView):
    permission_classes = [IsAdminOnly]

    def post(self, request, pk):
        report = generics.get_object_or_404(PlantDamageReport, pk=pk)
        input_ser = AssessDamageInputSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        assess_damage(report, user=request.user, **input_ser.validated_data)
        return Response({"success": True, "data": _report_data(pk)})


class DamageReportResolveComplaintView(APIView):
    permission_classes = [IsAdminOnly]

    def post(self, request, pk):
        report = generics.get_object_or_404(PlantDamageReport, pk=pk)
        input_ser = ResolveComplaintInputSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        resolve_complaint(report, **input_ser.validated_data)
        return Response({"success": True, "data": _report_data(pk)})


class ContractDamageReportsView(APIView):
    """The customer sees damage found on their plants and what it costs them."""
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfRentalContract]

    def get(self, request, pk):
        contract = generics.get_object_or_404(RentalContract.objects.select_related("rental_order"), pk=pk)
        self.check_object_permissions(request, contract)
        settle_unchallenged_compensations()
        reports = _reports().filter(contract=contract)
        return Response({"success": True, "data": PlantDamageReportSerializer(reports, many=True).data})


class DamageReportComplainView(APIView):
    """BR-19: the renting customer contests a bill within 3 days."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        report = generics.get_object_or_404(_reports(), pk=pk)
        if not is_rental_admin(request.user) and report.contract.rental_order.user_id != request.user.id:
            self.permission_denied(request)
        input_ser = ComplaintInputSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        complain(report, text=input_ser.validated_data["text"])
        return Response({"success": True, "data": _report_data(pk)})


class ShipmentReplacementDoneView(APIView):
    """The delivery staff puts the new plant in place and takes the damaged one back."""
    permission_classes = [permissions.IsAuthenticated, IsAssignedStaffOrAdmin]

    def post(self, request, pk):
        shipment = generics.get_object_or_404(ShipPlants.objects.select_related("staff__user"), pk=pk)
        self.check_object_permissions(request, shipment)
        input_ser = ReplacementDoneInputSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        report = complete_replacement(shipment, **input_ser.validated_data)
        return Response({"success": True, "data": _report_data(report.pk)})
