from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions.admin import IsAdminOnly
from apps.catalog.models import PlantAsset
from apps.catalog.serializers import PlantAssetSerializer
from apps.rentals.services.asset_history import asset_history


class PlantAssetHistoryView(APIView):
    """Thông tin một cây vật lý kèm toàn bộ lịch sử (mới nhất trước)."""

    permission_classes = [IsAdminOnly]

    def get(self, request, pk):
        asset = get_object_or_404(
            PlantAsset.objects.select_related("plant_detail__plant").prefetch_related("plant_detail__media"), pk=pk
        )
        return Response({"asset": PlantAssetSerializer(asset).data, "events": asset_history(asset)})
