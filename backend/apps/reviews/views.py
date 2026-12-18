from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions.admin import IsAdminOnly
from apps.catalog.models import Plants
from apps.reviews.models import PlantReview
from apps.reviews.serializers import AdminPlantReviewSerializer, PlantReviewSerializer, WriteReviewSerializer
from apps.reviews.services import NOT_ELIGIBLE_ERROR, review_source, summary
from config.exceptions import BusinessRuleError

LIST_SIZE = 50


class PlantReviewsView(APIView):
    """GET (ai cũng xem): điểm trung bình và đánh giá; POST: khách đã mua/thuê viết hoặc sửa đánh giá."""

    def get_permissions(self):
        return [permissions.AllowAny()] if self.request.method == "GET" else [permissions.IsAuthenticated()]

    def get(self, request, plant_id):
        plant = generics.get_object_or_404(Plants, pk=plant_id)
        reviews = plant.reviews.filter(is_hidden=False).select_related("user")[:LIST_SIZE]
        mine = plant.reviews.filter(user=request.user).first() if request.user.is_authenticated else None
        return Response(
            {
                **summary(plant),
                "results": PlantReviewSerializer(reviews, many=True).data,
                "my_review": PlantReviewSerializer(mine).data if mine else None,
                "can_review": review_source(request.user, plant) is not None,
            }
        )

    def post(self, request, plant_id):
        plant = generics.get_object_or_404(Plants, pk=plant_id)
        data = WriteReviewSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        source = review_source(request.user, plant)
        if source is None:
            raise BusinessRuleError(NOT_ELIGIBLE_ERROR)
        review, created = PlantReview.objects.update_or_create(
            plant=plant,
            user=request.user,
            defaults={
                "rating": data.validated_data["rating"],
                "comment": data.validated_data["comment"].strip(),
                "source": source,
            },
        )
        return Response(
            PlantReviewSerializer(review).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK
        )

    def delete(self, request, plant_id):
        PlantReview.objects.filter(plant_id=plant_id, user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminReviewListView(APIView):
    permission_classes = [IsAdminOnly]

    def get(self, request):
        reviews = PlantReview.objects.select_related("plant", "user")
        rating = request.query_params.get("rating", "").strip()
        if rating.isdigit():
            reviews = reviews.filter(rating=int(rating))
        if request.query_params.get("hidden", "").strip().lower() in ("1", "true"):
            reviews = reviews.filter(is_hidden=True)
        search = request.query_params.get("search", "").strip()
        if search:
            reviews = reviews.filter(plant__name__icontains=search)
        return Response({"success": True, "data": AdminPlantReviewSerializer(reviews[:200], many=True).data})


class AdminReviewVisibilityView(APIView):
    """Ẩn hoặc hiện lại một đánh giá (nội dung không phù hợp)."""
    permission_classes = [IsAdminOnly]

    def post(self, request, pk):
        review = generics.get_object_or_404(PlantReview.objects.select_related("plant", "user"), pk=pk)
        review.is_hidden = bool(request.data.get("hidden", not review.is_hidden))
        review.save(update_fields=["is_hidden", "updated_at"])
        return Response({"success": True, "data": AdminPlantReviewSerializer(review).data})
