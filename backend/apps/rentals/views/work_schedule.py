from datetime import date

from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.services.staff_sync import sync_staff_profile_for_user
from apps.accounts.models import Staff
from apps.rentals.permissions import IsRentalAdmin, IsStaffMember
from apps.rentals.services.job_planning import auto_assign_week, plan_care, plan_shipment
from apps.rentals.services.work_schedule import team_week_schedule, week_schedule

# Chặn năm quá xa để cộng trừ ngày trong tuần không vượt giới hạn của kiểu date.
YEAR_RANGE = range(2000, 2101)


def _requested_day(request) -> date | None:
    """`?date=YYYY-MM-DD`: một ngày bất kỳ trong tuần muốn xem; bỏ trống là tuần này."""
    raw = request.query_params.get("date", "").strip()
    if not raw:
        return None
    try:
        day = date.fromisoformat(raw)
    except ValueError:
        day = None
    if day is None or day.year not in YEAR_RANGE:
        raise ValidationError({"date": "Ngày không hợp lệ, cần dạng YYYY-MM-DD."})
    return day


class StaffMyScheduleView(APIView):
    """The signed-in staff member's own work week."""
    permission_classes = [IsStaffMember]

    def get(self, request):
        day = _requested_day(request)
        try:
            staff = request.user.staff_profile
        except Staff.DoesNotExist:
            staff = sync_staff_profile_for_user(request.user)
        if staff is None:
            return Response({"success": True, "data": None})
        return Response({"success": True, "data": week_schedule(day, staff=staff)})


class AdminWorkScheduleView(APIView):
    """The whole team's work week, including jobs nobody has been assigned to."""
    permission_classes = [IsRentalAdmin]

    def get(self, request):
        return Response({"success": True, "data": team_week_schedule(_requested_day(request))})


class _PlanJobInputSerializer(serializers.Serializer):
    staff = serializers.UUIDField(required=False)
    date = serializers.DateField(required=False)
    time = serializers.TimeField(required=False)


class _PlanJobView(APIView):
    """Admin picks who does a job and when; only the fields that are sent change."""
    permission_classes = [IsRentalAdmin]
    plan = None

    def patch(self, request, pk):
        serializer = _PlanJobInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        type(self).plan(pk, staff_id=data.get("staff"), day=data.get("date"), clock=data.get("time"))
        return Response({"success": True})


class AdminPlanShipmentView(_PlanJobView):
    plan = staticmethod(plan_shipment)


class AdminPlanCareView(_PlanJobView):
    plan = staticmethod(plan_care)


class AdminAutoAssignWeekView(APIView):
    """Pick staff for every unassigned job of the week in `?date=`."""
    permission_classes = [IsRentalAdmin]

    def post(self, request):
        return Response({"success": True, **auto_assign_week(_requested_day(request))})
