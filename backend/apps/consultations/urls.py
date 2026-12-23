from django.urls import path

from apps.consultations.views import (
    AdminConsultationDetailView,
    AdminConsultationListView,
    AdminConsultationSummaryView,
    ConsultationCreateView,
    MyConsultationCancelView,
    MyConsultationListView,
)

app_name = "consultations"

urlpatterns = [
    path("", ConsultationCreateView.as_view(), name="consultation-create"),
    path("mine/", MyConsultationListView.as_view(), name="consultation-mine"),
    path("<uuid:pk>/cancel/", MyConsultationCancelView.as_view(), name="consultation-cancel"),
    path("admin/", AdminConsultationListView.as_view(), name="admin-consultation-list"),
    path("admin/summary/", AdminConsultationSummaryView.as_view(), name="admin-consultation-summary"),
    path("admin/<uuid:pk>/", AdminConsultationDetailView.as_view(), name="admin-consultation-detail"),
]
