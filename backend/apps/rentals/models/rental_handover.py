from django.conf import settings
from django.db import models

from apps.common.models.base import UUIDTimeStampedModel

from .rental_order import RentalOrder
from .ship_plants import ShipPlants


class RentalHandover(UUIDTimeStampedModel):
    """Biên bản bàn giao: nhân viên giao lập kèm ảnh từng cây, khách xác nhận trên web."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Chờ khách xác nhận"
        CONFIRMED = "CONFIRMED", "Khách đã xác nhận"
        REJECTED = "REJECTED", "Khách không đồng ý"

    rental_order = models.ForeignKey(
        RentalOrder, on_delete=models.CASCADE, related_name="handovers", verbose_name="Đơn thuê"
    )
    shipment = models.ForeignKey(
        ShipPlants, on_delete=models.PROTECT, related_name="handovers", verbose_name="Vận đơn giao"
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="rental_handovers",
        verbose_name="Người lập",
    )
    # [{asset, asset_code, plant_name, size, health, photo}] chụp lại lúc bàn giao.
    items = models.JSONField(default=list, verbose_name="Cây bàn giao")
    notes = models.TextField(blank=True, verbose_name="Ghi chú của nhân viên giao")
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True, verbose_name="Trạng thái"
    )
    responded_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm khách phản hồi")
    reject_reason = models.TextField(blank=True, verbose_name="Lý do khách không đồng ý")
    ip_address = models.GenericIPAddressField(null=True, blank=True, verbose_name="Địa chỉ IP khi xác nhận")
    user_agent = models.CharField(max_length=500, blank=True, verbose_name="Trình duyệt khi xác nhận")

    class Meta:
        db_table = "rental_handovers"
        verbose_name = "Biên bản bàn giao"
        verbose_name_plural = "Biên bản bàn giao"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.rental_order.order_code} - {self.get_status_display()}"
