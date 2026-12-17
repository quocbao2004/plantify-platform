from django.conf import settings
from django.db import models

from apps.catalog.models import PlantAsset
from apps.common.models.base import UUIDTimeStampedModel

from .maintenance_task import MaintenanceTask
from .rental_contract import RentalContract
from .ship_plants import ShipPlants


class PlantDamageReport(UUIDTimeStampedModel):
    """Biên bản đánh giá hư hỏng (6b, mục 4.6): một cây hư hại và cách xử lý."""

    class Status(models.TextChoices):
        PENDING_REVIEW = "PENDING_REVIEW", "Chờ quản lý đánh giá"
        REPLACING = "REPLACING", "Đang đổi cây"
        RESOLVED = "RESOLVED", "Đã xử lý"

    class Cause(models.TextChoices):
        NATURAL = "NATURAL", "Do tự nhiên"
        CUSTOMER = "CUSTOMER", "Do khách"

    class Severity(models.TextChoices):
        MINOR = "MINOR", "Nhẹ"
        MAJOR = "MAJOR", "Nặng"
        LOST = "LOST", "Chết / Mất"

    class CompensationStatus(models.TextChoices):
        NONE = "NONE", "Không bồi thường"
        PENDING = "PENDING", "Chờ khách khiếu nại"
        DISPUTED = "DISPUTED", "Khách đang khiếu nại"
        ACCEPTED = "ACCEPTED", "Đã chốt, trừ vào cọc khi quyết toán"
        WAIVED = "WAIVED", "Miễn bồi thường"

    contract = models.ForeignKey(
        RentalContract, on_delete=models.CASCADE, related_name="damage_reports", verbose_name="Hợp đồng"
    )
    asset = models.ForeignKey(
        PlantAsset, on_delete=models.PROTECT, related_name="damage_reports", verbose_name="Cây hư hại"
    )
    source_task = models.ForeignKey(
        MaintenanceTask,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="damage_reports",
        verbose_name="Lượt chăm sóc phát hiện",
    )
    # Phát hiện lúc thu hồi: hợp đồng đã kết thúc nên không đổi cây.
    at_return = models.BooleanField(default=False, verbose_name="Phát hiện khi thu hồi")
    evidence_photo = models.TextField(blank=True, verbose_name="Ảnh hiện trạng")
    staff_notes = models.TextField(blank=True, verbose_name="Ghi chú của nhân viên")
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.PENDING_REVIEW, db_index=True, verbose_name="Trạng thái"
    )

    cause = models.CharField(max_length=20, choices=Cause.choices, blank=True, verbose_name="Nguyên nhân")
    severity = models.CharField(max_length=20, choices=Severity.choices, blank=True, verbose_name="Mức độ")
    assessment_notes = models.TextField(blank=True, verbose_name="Kết luận của quản lý")
    assessed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assessed_damage_reports",
        verbose_name="Người đánh giá",
    )
    assessed_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm đánh giá")

    reference_price = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, verbose_name="Giá bán tham chiếu"
    )
    compensation_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, verbose_name="Tiền bồi thường"
    )
    compensation_status = models.CharField(
        max_length=20,
        choices=CompensationStatus.choices,
        default=CompensationStatus.NONE,
        db_index=True,
        verbose_name="Tình trạng bồi thường",
    )
    complaint_deadline = models.DateTimeField(null=True, blank=True, verbose_name="Hạn khiếu nại")
    complaint = models.TextField(blank=True, verbose_name="Nội dung khiếu nại")
    complained_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm khiếu nại")
    complaint_response = models.TextField(blank=True, verbose_name="Phản hồi khiếu nại")
    complaint_resolved_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm xử lý khiếu nại")

    replacement_asset = models.ForeignKey(
        PlantAsset,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="replacing_reports",
        verbose_name="Cây thay thế",
    )
    replacement_shipment = models.OneToOneField(
        ShipPlants,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="damage_report",
        verbose_name="Vận đơn đổi cây",
    )
    replaced_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm đổi cây")

    class Meta:
        db_table = "plant_damage_reports"
        verbose_name = "Biên bản hư hỏng cây"
        verbose_name_plural = "Biên bản hư hỏng cây"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.contract.contract_code} - {self.asset.asset_code} ({self.get_status_display()})"
