from django.contrib import admin

from apps.consultations.models import ConsultationRequest


@admin.register(ConsultationRequest)
class ConsultationRequestAdmin(admin.ModelAdmin):
    list_display = ("request_code", "customer_name", "phone", "topic", "status", "created_at")
    list_filter = ("status", "topic", "created_at")
    search_fields = ("request_code", "customer_name", "phone", "email")
    readonly_fields = ("id", "request_code", "created_at", "updated_at")
