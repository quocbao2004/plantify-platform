from django.db.models import Avg, Count

from apps.orders.models import PurchaseOrder
from apps.rentals.models import RentalOrder
from apps.reviews.models import PlantReview

# Khách đánh giá được khi đã nhận cây: đơn mua hoàn thành, hoặc đơn thuê đang thuê / đã kết thúc.
RENTAL_RECEIVED = (RentalOrder.RentalStatus.ACTIVE, RentalOrder.RentalStatus.COMPLETED)

NOT_ELIGIBLE_ERROR = "Bạn chỉ đánh giá được cây đã mua (đơn hoàn thành) hoặc đã thuê và nhận cây."


def review_source(user, plant) -> str | None:
    if not user or not user.is_authenticated:
        return None
    if PurchaseOrder.objects.filter(
        user=user, status=PurchaseOrder.OrderStatus.COMPLETED, details__plant_detail__plant=plant
    ).exists():
        return PlantReview.Source.PURCHASE
    if RentalOrder.objects.filter(
        user=user, status__in=RENTAL_RECEIVED, details__plant_detail__plant=plant
    ).exists():
        return PlantReview.Source.RENTAL
    return None


def summary(plant) -> dict:
    visible = plant.reviews.filter(is_hidden=False)
    stats = visible.aggregate(average=Avg("rating"), count=Count("id"))
    counts = dict(visible.values_list("rating").annotate(n=Count("id")))
    return {
        "average": round(stats["average"], 1) if stats["average"] is not None else None,
        "count": stats["count"],
        "distribution": {str(star): counts.get(star, 0) for star in range(5, 0, -1)},
    }
