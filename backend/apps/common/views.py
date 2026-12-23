"""API của đồng hồ demo: xem "hôm nay" của hệ thống và tua ngày khi trình bày."""

from django.conf import settings
from django.utils import timezone
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions.admin import IsAdminOnly
from apps.common import demo_clock

MAX_ADVANCE_DAYS = 400


def clock_state() -> dict:
    current = timezone.localtime()
    return {
        "enabled": settings.DEMO_MODE,
        "now": current,
        "today": current.date(),
        "offset_days": round(demo_clock.offset().total_seconds() / 86400),
    }


class AdvanceClockSerializer(serializers.Serializer):
    days = serializers.IntegerField(min_value=1, max_value=MAX_ADVANCE_DAYS, required=False)
    reset = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs):
        if not attrs["reset"] and not attrs.get("days"):
            raise serializers.ValidationError({"days": "Chọn số ngày cần tua."})
        return attrs


class DemoClockView(APIView):
    """GET: ai cũng xem được (thanh ngày hiển thị cho mọi vai trò). POST: quản lý tua ngày.

    Sau khi tua, chạy ngay lịch tự động của mảng thuê để hệ thống "bắt kịp" ngày mới:
    hủy đơn quá hạn ký/trả, tự xác nhận sau 48 giờ, phát hành hóa đơn, nhắc hết hạn, tạo lượt thu hồi.
    """

    def get_permissions(self):
        if self.request.method == "GET":
            return [permissions.AllowAny()]
        return [IsAdminOnly()]

    def get(self, request):
        return Response({"success": True, "data": clock_state()})

    def post(self, request):
        if not settings.DEMO_MODE:
            return Response(
                {"success": False, "error": {"code": "DEMO_MODE_OFF", "message": "Chưa bật chế độ demo (DEMO_MODE)."}},
                status=status.HTTP_403_FORBIDDEN,
            )
        data = AdvanceClockSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        if data.validated_data["reset"]:
            demo_clock.reset()
        else:
            demo_clock.advance(data.validated_data["days"])

        from apps.rentals.services.contract_signing import expire_unsigned_orders
        from apps.rentals.services.first_payment import expire_unpaid_orders
        from apps.rentals.services.scheduler_runs import run_manually

        expired = {
            "orders_unsigned_cancelled": expire_unsigned_orders(),
            "orders_unpaid_cancelled": expire_unpaid_orders(),
        }
        run = run_manually()
        return Response(
            {
                "success": True,
                "data": {
                    **clock_state(),
                    "scheduler": {**expired, **(run.result or {})},
                    "scheduler_error": run.error,
                },
            }
        )
