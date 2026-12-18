from django.db import models

from apps.common.models.base import UUIDTimeStampedModel


class SchedulerRun(UUIDTimeStampedModel):
    """Một lượt chạy lịch hằng ngày của mảng cho thuê; lịch tự động chỉ chạy một lượt mỗi ngày."""

    class Trigger(models.TextChoices):
        SCHEDULE = "SCHEDULE", "Tự động theo lịch"
        MANUAL = "MANUAL", "Quản lý bấm chạy"

    run_date = models.DateField(db_index=True, verbose_name="Ngày chạy")
    trigger = models.CharField(max_length=20, choices=Trigger.choices, verbose_name="Cách kích hoạt")
    started_at = models.DateTimeField(verbose_name="Bắt đầu")
    finished_at = models.DateTimeField(null=True, blank=True, verbose_name="Kết thúc")
    result = models.JSONField(default=dict, blank=True, verbose_name="Kết quả")
    error = models.TextField(blank=True, verbose_name="Lỗi")

    class Meta:
        db_table = "rental_scheduler_runs"
        verbose_name = "Lượt chạy lịch cho thuê"
        verbose_name_plural = "Lượt chạy lịch cho thuê"
        ordering = ["-started_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["run_date"],
                condition=models.Q(trigger="SCHEDULE"),
                name="one_scheduled_run_per_day",
            )
        ]

    def __str__(self):
        return f"{self.run_date} ({self.get_trigger_display()})"
