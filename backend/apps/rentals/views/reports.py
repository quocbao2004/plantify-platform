from django.http import HttpResponse
from django.utils.dateparse import parse_date
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions.admin import IsAdminOnly
from apps.rentals.services.reports import build_report, default_range, export_excel
from config.exceptions import BusinessRuleError

RANGE_ERROR = "Khoảng thời gian không hợp lệ: ngày bắt đầu phải trước ngày kết thúc và không quá 3 năm."
MAX_DAYS = 366 * 3
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _range(request):
    default_from, default_to = default_range()
    date_from = parse_date(request.query_params.get("from", "") or "") or default_from
    date_to = parse_date(request.query_params.get("to", "") or "") or default_to
    if date_from > date_to or (date_to - date_from).days > MAX_DAYS:
        raise BusinessRuleError(RANGE_ERROR)
    return date_from, date_to


class RentalReportView(APIView):
    """Báo cáo mảng cho thuê trong khoảng ?from=YYYY-MM-DD&to=YYYY-MM-DD (mặc định 12 tháng gần nhất)."""
    permission_classes = [IsAdminOnly]

    def get(self, request):
        return Response({"success": True, "data": build_report(*_range(request))})


class RentalReportExportView(APIView):
    permission_classes = [IsAdminOnly]

    def get(self, request):
        date_from, date_to = _range(request)
        response = HttpResponse(export_excel(build_report(date_from, date_to)), content_type=XLSX)
        response["Content-Disposition"] = (
            f'attachment; filename="bao-cao-cho-thue_{date_from:%Y%m%d}_{date_to:%Y%m%d}.xlsx"'
        )
        return response
