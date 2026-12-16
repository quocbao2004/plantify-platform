"""How many plants of a size can still be rented out."""
from collections import Counter
from collections.abc import Iterable
from uuid import UUID

from django.db.models import Count, IntegerField, OuterRef, Q, Subquery, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.catalog.models import PlantAsset, PlantsDetail
from apps.rentals.constants.orders import PLANT_NOT_ENOUGH_ERROR, PLANT_OUT_OF_STOCK_ERROR
from apps.rentals.models import RentalContract, RentalOrder, RentalOrderDetail
from config.exceptions import ConflictError

RENTABLE_HEALTH = (PlantAsset.HealthCondition.EXCELLENT, PlantAsset.HealthCondition.FAIR)

# Đơn đã duyệt nhưng chưa gán cây: cây vẫn "đang rảnh" trong kho nên phải trừ ra.
HOLDING_ORDER_STATUSES = (
    RentalOrder.RentalStatus.APPROVED,
    RentalOrder.RentalStatus.CONTRACT_SIGNED,
    RentalOrder.RentalStatus.PAID,
)


def load_variants(variant_ids: Iterable[UUID]) -> dict[UUID, PlantsDetail]:
    """Sizes by id, each with the counts that ``available_quantity`` needs."""
    held = (
        RentalOrderDetail.objects.filter(
            plant_detail=OuterRef("pk"), rental_order__status__in=HOLDING_ORDER_STATUSES
        )
        # Quá hạn ký thì không giữ cây nữa, kể cả khi đơn chưa kịp được hủy.
        .exclude(
            rental_order__contract__status=RentalContract.ContractStatus.DRAFT,
            rental_order__contract__sign_deadline__lte=timezone.now(),
        )
        .order_by()
        .values("plant_detail")
        .annotate(total=Sum("quantity"))
        .values("total")
    )
    variants = (
        PlantsDetail.objects.select_related("plant__category")
        .annotate(
            total_assets=Count("assets"),
            healthy_assets=Count(
                "assets",
                filter=Q(
                    assets__status=PlantAsset.AssetStatus.AVAILABLE,
                    assets__health_condition__in=RENTABLE_HEALTH,
                ),
            ),
            held_quantity=Coalesce(Subquery(held, output_field=IntegerField()), 0),
        )
        .filter(pk__in=list(variant_ids))
    )
    return {variant.pk: variant for variant in variants}


def available_quantity(variant: PlantsDetail) -> int:
    # BR-14: khi SKU đã gắn mã từng cây thì đếm cây khỏe đang rảnh, chưa gắn thì theo tồn kho.
    in_store = variant.healthy_assets if variant.total_assets else variant.stock_quantity
    return max(0, in_store - variant.held_quantity)


def ensure_available(variant: PlantsDetail, quantity: int) -> int:
    available = available_quantity(variant)
    name = f"{variant.plant.name} ({variant.size})" if variant.size else variant.plant.name
    if available < 1:
        raise ConflictError(PLANT_OUT_OF_STOCK_ERROR.format(name=name))
    if quantity > available:
        raise ConflictError(PLANT_NOT_ENOUGH_ERROR.format(name=name, available=available))
    return available


def ensure_order_available(order: RentalOrder) -> None:
    """Check a pending order inside the transaction that approves it."""
    needed: Counter = Counter()
    for detail in order.details.all():
        needed[detail.plant_detail_id] += detail.quantity
    # Khóa từng cỡ cây để hai đơn được duyệt cùng lúc không giữ trùng cây.
    list(PlantsDetail.objects.select_for_update().filter(pk__in=needed).order_by("pk"))
    variants = load_variants(needed)
    for variant_id, quantity in needed.items():
        ensure_available(variants[variant_id], quantity)
