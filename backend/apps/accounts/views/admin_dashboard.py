from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.constants.dashboard import DASHBOARD_DEFAULT_PERIOD
from apps.accounts.permissions.admin import IsAdminOnly
from apps.accounts.services.admin_dashboard import get_admin_dashboard_summary
from apps.accounts.services.admin_sidebar import get_admin_sidebar_counts


class AdminDashboardSummaryView(APIView):
    """
    API tổng hợp số liệu thực tế cho Admin Dashboard.
    """

    permission_classes = [IsAdminOnly]

    def get(self, request):
        period = (
            request.query_params.get("period", DASHBOARD_DEFAULT_PERIOD)
            .strip()
            .lower()
        )
        return Response(get_admin_dashboard_summary(period=period))


class AdminSidebarCountsView(APIView):
    """Số việc đang chờ quản lý xử lý theo từng mục của sidebar."""

    permission_classes = [IsAdminOnly]

    def get(self, request):
        return Response(get_admin_sidebar_counts())
