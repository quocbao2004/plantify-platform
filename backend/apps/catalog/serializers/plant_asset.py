import re
from rest_framework import serializers
from apps.catalog.models import PlantAsset, PlantsDetail

# Quản lý chỉ tự đổi qua lại giữa các trạng thái này; "Đã đặt trước", "Đang cho
# thuê", "Đã bán" do luồng đơn thuê cập nhật, sửa tay sẽ lệch với hợp đồng.
MANUAL_ASSET_STATUSES = {
    PlantAsset.AssetStatus.AVAILABLE,
    PlantAsset.AssetStatus.MAINTENANCE,
    PlantAsset.AssetStatus.RETIRED,
}
ASSET_CODE_LOCKED = "Không thể đổi mã cây: mã đã in trên tem QR."
STATUS_LOCKED = "Trạng thái này do đơn thuê tự cập nhật, không sửa tay được."
SIZE_OTHER_PLANT = "Chỉ được chuyển sang size khác của cùng loại cây."
SIZE_LOCKED = "Không thể đổi size khi cây đang được đặt, cho thuê hoặc đã bán."


class PlantAssetSerializer(serializers.ModelSerializer):
    plant_name = serializers.CharField(source="plant_detail.plant.name", read_only=True)
    plant_id = serializers.UUIDField(source="plant_detail.plant.id", read_only=True)
    size = serializers.CharField(source="plant_detail.size", read_only=True)
    sku = serializers.CharField(source="plant_detail.sku", read_only=True)
    care_guide = serializers.CharField(source="plant_detail.plant.care_guide", read_only=True)
    description = serializers.CharField(source="plant_detail.plant.description", read_only=True)
    primary_image = serializers.SerializerMethodField()
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    health_display = serializers.CharField(source="get_health_condition_display", read_only=True)

    class Meta:
        model = PlantAsset
        fields = [
            "id",
            "plant_detail",
            "plant_id",
            "plant_name",
            "size",
            "sku",
            "asset_code",
            "status",
            "status_display",
            "health_condition",
            "health_display",
            "current_location",
            "notes",
            "primary_image",
            "care_guide",
            "description",
            "last_inspected_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate(self, attrs):
        asset = self.instance
        if asset is None:
            return attrs
        errors = {}
        if "asset_code" in attrs and attrs["asset_code"] != asset.asset_code:
            errors["asset_code"] = ASSET_CODE_LOCKED
        new_status = attrs.get("status", asset.status)
        if new_status != asset.status and not (
            asset.status in MANUAL_ASSET_STATUSES and new_status in MANUAL_ASSET_STATUSES
        ):
            errors["status"] = STATUS_LOCKED
        new_detail = attrs.get("plant_detail")
        if new_detail is not None and new_detail.pk != asset.plant_detail_id:
            if new_detail.plant_id != asset.plant_detail.plant_id:
                errors["plant_detail"] = SIZE_OTHER_PLANT
            elif asset.status not in MANUAL_ASSET_STATUSES:
                errors["plant_detail"] = SIZE_LOCKED
        if errors:
            raise serializers.ValidationError(errors)
        return attrs

    def get_primary_image(self, obj):
        detail = obj.plant_detail
        if detail:
            for m in detail.media.all():
                if m.is_primary:
                    return m.file_url
            first_media = detail.media.first()
            if first_media:
                return first_media.file_url
        return None


class BatchGenerateAssetsSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận yêu cầu sinh hàng loạt mã số riêng cho cây cảnh.
    """
    plant_detail_id = serializers.UUIDField(required=True)
    quantity = serializers.IntegerField(min_value=1, max_value=500, default=10)
    prefix = serializers.CharField(max_length=20, required=False, allow_blank=True)
    location = serializers.CharField(max_length=255, required=False, default="Kho trung tâm")

    def validate_plant_detail_id(self, value):
        if not PlantsDetail.objects.filter(id=value).exists():
            raise serializers.ValidationError("Không tìm thấy biến thể cây cảnh (PlantsDetail) tương ứng.")
        return value

    def create(self, validated_data):
        from apps.catalog.utils.plant_code import generate_plant_assets_for_detail

        plant_detail = PlantsDetail.objects.get(id=validated_data["plant_detail_id"])
        quantity = validated_data["quantity"]
        location = validated_data.get("location") or "Kho trung tâm"
        custom_prefix = validated_data.get("prefix", "").strip() or None

        created_assets = generate_plant_assets_for_detail(
            plant_detail=plant_detail,
            quantity=quantity,
            prefix=custom_prefix,
            location=location,
        )

        # Cập nhật lại tồn kho của plant_detail
        available_count = PlantAsset.objects.filter(
            plant_detail=plant_detail,
            status=PlantAsset.AssetStatus.AVAILABLE,
        ).count()
        plant_detail.stock_quantity = available_count
        plant_detail.save(update_fields=["stock_quantity"])

        return created_assets

        return created_assets


class PublicPlantAssetSerializer(PlantAssetSerializer):
    """Dữ liệu cho trang quét QR công khai: bỏ vị trí (có thể là địa chỉ khách) và ghi chú nội bộ."""

    class Meta(PlantAssetSerializer.Meta):
        fields = [f for f in PlantAssetSerializer.Meta.fields if f not in ("current_location", "notes")]
