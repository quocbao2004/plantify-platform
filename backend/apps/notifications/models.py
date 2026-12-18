from django.conf import settings
from django.db import models

from apps.common.models.base import UUIDTimeStampedModel


class Notification(UUIDTimeStampedModel):
    """Thông báo hiện ở chuông trên web cho khách, nhân viên và quản lý."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications", verbose_name="Người nhận"
    )
    kind = models.CharField(max_length=40, db_index=True, verbose_name="Loại")
    title = models.CharField(max_length=200, verbose_name="Tiêu đề")
    body = models.TextField(blank=True, verbose_name="Nội dung")
    link = models.CharField(max_length=255, blank=True, verbose_name="Đường dẫn trên web")
    read_at = models.DateTimeField(null=True, blank=True, verbose_name="Đã đọc lúc")

    class Meta:
        db_table = "notifications"
        verbose_name = "Thông báo"
        verbose_name_plural = "Thông báo"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "read_at"], name="notification_unread_idx")]

    def __str__(self):
        return f"{self.user_id}: {self.title}"
