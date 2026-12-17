from django.urls import path
from apps.catalog.views import (
    CategoryListCreateView,
    CategoryDetailView,
    PlantsBySlugView,
    PlantsListCreateView,
    PlantsDetailView,
    PlantsDetailItemListCreateView,
    PlantsDetailItemView,
    ImageUploadView,
    PlantAssetListView,
    PlantAssetDetailView,
    PlantAssetBatchGenerateView,
    PlantAssetSummaryView,
)

app_name = "catalog"

urlpatterns = [
    # Image Upload
    path("upload-image/", ImageUploadView.as_view(), name="image-upload"),

    # Plant Assets (Serialized Individual Plants & QR tracking)
    path("plant-assets/", PlantAssetListView.as_view(), name="plant-asset-list"),
    path("plant-assets/batch-generate/", PlantAssetBatchGenerateView.as_view(), name="plant-asset-batch-generate"),
    path("plant-assets/summary/", PlantAssetSummaryView.as_view(), name="plant-asset-summary"),
    path("plant-assets/<str:pk>/", PlantAssetDetailView.as_view(), name="plant-asset-detail"),

    # Categories
    path("categories/", CategoryListCreateView.as_view(), name="category-list"),
    path("categories/<uuid:pk>/", CategoryDetailView.as_view(), name="category-detail"),

    # Plants
    path("plants/", PlantsListCreateView.as_view(), name="plants-list"),
    path("plants/<uuid:pk>/", PlantsDetailView.as_view(), name="plants-detail"),
    path("plants/<slug:slug>/", PlantsBySlugView.as_view(), name="plants-by-slug"),
    path("plant-details/", PlantsDetailItemListCreateView.as_view(), name="plant-details-list"),
    path("plant-details/<uuid:pk>/", PlantsDetailItemView.as_view(), name="plant-details-detail"),

    # Backward-compatible Product Aliases for Frontend
    path("products/", PlantsListCreateView.as_view(), name="product-list"),
    path("products/<str:pk>/", PlantsDetailView.as_view(), name="product-detail"),
]
