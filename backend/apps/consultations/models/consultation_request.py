from django.db import models

from apps.accounts.models import User
from apps.catalog.models import Plants
from apps.common.models.base import UUIDTimeStampedModel
from apps.consultations.constants import (
    ConsultationStatus,
    ConsultationTopic,
    LightCondition,
    SpaceType,
)


class ConsultationRequest(UUIDTimeStampedModel):
    """Customer consultation request for plant purchase, rental, care, or space design."""

    request_code = models.CharField(
        max_length=50,
        unique=True,
        db_index=True,
        verbose_name="Mã yêu cầu",
    )
    user = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="consultation_requests",
        verbose_name="Khách hàng",
    )
    plant = models.ForeignKey(
        Plants,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="consultation_requests",
        verbose_name="Cây quan tâm",
    )

    customer_name = models.CharField(max_length=255, verbose_name="Họ tên khách hàng")
    phone = models.CharField(max_length=20, db_index=True, verbose_name="Số điện thoại")
    email = models.EmailField(blank=True, default="", verbose_name="Email")

    topic = models.CharField(
        max_length=30,
        choices=ConsultationTopic.choices,
        default=ConsultationTopic.BUY,
        db_index=True,
        verbose_name="Chủ đề tư vấn",
    )
    space_type = models.CharField(
        max_length=30,
        choices=SpaceType.choices,
        blank=True,
        default="",
        verbose_name="Không gian đặt cây",
    )
    light_condition = models.CharField(
        max_length=30,
        choices=LightCondition.choices,
        blank=True,
        default="",
        verbose_name="Điều kiện ánh sáng",
    )
    budget_range = models.CharField(
        max_length=100,
        blank=True,
        default="",
        verbose_name="Ngân sách dự kiến",
    )
    preferred_contact_time = models.CharField(
        max_length=100,
        blank=True,
        default="",
        verbose_name="Khung giờ tiện liên hệ",
    )
    notes = models.TextField(verbose_name="Nội dung cần tư vấn")

    status = models.CharField(
        max_length=20,
        choices=ConsultationStatus.choices,
        default=ConsultationStatus.PENDING,
        db_index=True,
        verbose_name="Trạng thái",
    )
    assigned_to = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_consultations",
        verbose_name="Nhân viên phụ trách",
    )
    consultation_result = models.TextField(
        blank=True,
        default="",
        verbose_name="Kết quả tư vấn cho khách",
    )
    internal_note = models.TextField(
        blank=True,
        default="",
        verbose_name="Ghi chú nội bộ",
    )
    cancel_reason = models.TextField(
        blank=True,
        default="",
        verbose_name="Lý do hủy",
    )
    contacted_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Thời điểm bắt đầu liên hệ",
    )
    completed_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Thời điểm hoàn tất",
    )

    class Meta:
        db_table = "consultation_requests"
        ordering = ["-created_at"]
        verbose_name = "Yêu cầu tư vấn"
        verbose_name_plural = "Yêu cầu tư vấn"

    def __str__(self) -> str:
        return f"{self.request_code} - {self.customer_name} ({self.phone})"
