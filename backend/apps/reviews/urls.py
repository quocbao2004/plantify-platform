from django.urls import path

from apps.reviews.views import AdminReviewListView, AdminReviewVisibilityView, PlantReviewsView

app_name = "reviews"

urlpatterns = [
    path("plants/<uuid:plant_id>/", PlantReviewsView.as_view(), name="plant-reviews"),
    path("admin/", AdminReviewListView.as_view(), name="admin-list"),
    path("admin/<uuid:pk>/visibility/", AdminReviewVisibilityView.as_view(), name="admin-visibility"),
]
