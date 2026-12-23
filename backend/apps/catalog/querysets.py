from django.db.models import Count, Q

from apps.catalog.models import PlantAsset, Plants, PlantsDetail


def public_plants(queryset=None):
    if queryset is None:
        queryset = Plants.objects.all()
    return queryset.filter(is_active=True, category__is_active=True)


def variants_with_asset_counts(queryset=None):
    """Biến thể kèm sẵn số cây vật lý, để PlantsDetailSerializer không đếm lại theo từng dòng."""
    if queryset is None:
        queryset = PlantsDetail.objects.all()
    # Truy vấn có GROUP BY thì Django bỏ Meta.ordering, nên ghi lại thứ tự cho rõ.
    return queryset.annotate(
        assets_total=Count("assets"),
        assets_available=Count("assets", filter=Q(assets__status=PlantAsset.AssetStatus.AVAILABLE)),
    ).order_by(*PlantsDetail._meta.ordering)
