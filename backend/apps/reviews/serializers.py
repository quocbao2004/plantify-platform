from rest_framework import serializers

from apps.reviews.models import PlantReview


class PlantReviewSerializer(serializers.ModelSerializer):
    author = serializers.SerializerMethodField()
    source_display = serializers.CharField(source="get_source_display", read_only=True)

    class Meta:
        model = PlantReview
        fields = ["id", "rating", "comment", "source", "source_display", "author", "created_at", "updated_at"]
        read_only_fields = fields

    def get_author(self, review) -> str:
        """Tên hiển thị rút gọn để không lộ họ tên đầy đủ của khách."""
        name = (review.user.full_name or "").strip()
        if not name:
            return "Khách hàng"
        parts = name.split()
        return parts[-1] if len(parts) == 1 else f"{parts[-1]} {parts[0][0]}."


class AdminPlantReviewSerializer(PlantReviewSerializer):
    plant_name = serializers.CharField(source="plant.name", read_only=True)
    customer_email = serializers.EmailField(source="user.email", read_only=True)

    class Meta(PlantReviewSerializer.Meta):
        fields = PlantReviewSerializer.Meta.fields + ["plant", "plant_name", "customer_email", "is_hidden"]
        read_only_fields = fields


class WriteReviewSerializer(serializers.Serializer):
    rating = serializers.IntegerField(min_value=1, max_value=5)
    comment = serializers.CharField(required=False, allow_blank=True, default="", max_length=2000)
