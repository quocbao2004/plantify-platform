from django.db import models

from apps.catalog.models import PlantAsset
from apps.common.models.base import UUIDTimeStampedModel

from .rental_order import RentalOrder
from .rental_order_detail import RentalOrderDetail


class RentalOrderAsset(UUIDTimeStampedModel):
    """A physical plant picked from the warehouse for one line of a rental order."""

    rental_order = models.ForeignKey(
        RentalOrder, on_delete=models.CASCADE, related_name="assets", verbose_name="Đơn thuê"
    )
    detail = models.ForeignKey(
        RentalOrderDetail, on_delete=models.CASCADE, related_name="assets", verbose_name="Dòng cây thuê"
    )
    asset = models.ForeignKey(
        PlantAsset, on_delete=models.PROTECT, related_name="rental_assignments", verbose_name="Cây được gán"
    )
    buyout = models.ForeignKey(
        "rentals.RentalBuyout",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="links",
        verbose_name="Khách đã mua lại cây (BR-22)",
    )
    bought_out_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm khách mua lại")

    class Meta:
        db_table = "rental_order_assets"
        verbose_name = "Cây gán cho đơn thuê"
        verbose_name_plural = "Cây gán cho đơn thuê"
        ordering = ["asset__asset_code"]
        constraints = [
            models.UniqueConstraint(fields=["rental_order", "asset"], name="unique_asset_per_rental_order"),
        ]

    def __str__(self):
        return f"{self.rental_order.order_code} - {self.asset.asset_code}"
