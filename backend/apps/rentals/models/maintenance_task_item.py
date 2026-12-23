from django.db import models

from apps.catalog.models import PlantAsset
from apps.common.models.base import UUIDTimeStampedModel

from .damage_report import PlantDamageReport
from .maintenance_task import MaintenanceTask


class MaintenanceTaskItem(UUIDTimeStampedModel):
    """What the care staff found on one plant during one visit (BR-18)."""

    task = models.ForeignKey(
        MaintenanceTask, on_delete=models.CASCADE, related_name="items", verbose_name="Lượt chăm sóc"
    )
    asset = models.ForeignKey(
        PlantAsset, on_delete=models.PROTECT, related_name="care_checks", verbose_name="Cây được chăm sóc"
    )
    health_status = models.CharField(
        max_length=20, choices=MaintenanceTask.HealthStatus.choices, verbose_name="Đánh giá sức khỏe"
    )
    photo = models.TextField(verbose_name="Ảnh sau chăm sóc")
    notes = models.TextField(blank=True, verbose_name="Ghi chú")
    # Cây hư hại: nhân viên đánh giá tại chỗ nguyên nhân và mức độ, chép sang biên bản hư hỏng.
    damage_cause = models.CharField(
        max_length=20, choices=PlantDamageReport.Cause.choices, blank=True, verbose_name="Nguyên nhân hư hại"
    )
    damage_severity = models.CharField(
        max_length=20, choices=PlantDamageReport.Severity.choices, blank=True, verbose_name="Mức độ hư hại"
    )

    class Meta:
        db_table = "maintenance_task_items"
        verbose_name = "Đánh giá cây trong lượt chăm sóc"
        verbose_name_plural = "Đánh giá cây trong lượt chăm sóc"
        ordering = ["asset__asset_code"]
        constraints = [
            models.UniqueConstraint(fields=["task", "asset"], name="unique_asset_per_maintenance_task"),
        ]

    def __str__(self):
        return f"{self.task.task_code} - {self.asset.asset_code} ({self.health_status})"
