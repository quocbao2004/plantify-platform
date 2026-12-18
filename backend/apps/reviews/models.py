from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.catalog.models import Plants
from apps.common.models.base import UUIDTimeStampedModel


class PlantReview(UUIDTimeStampedModel):
    """Đánh giá của khách đã mua hoặc thuê cây; mỗi khách một đánh giá cho mỗi loại cây (sửa được)."""

    class Source(models.TextChoices):
        PURCHASE = "PURCHASE", "Đã mua"
        RENTAL = "RENTAL", "Đã thuê"

    plant = models.ForeignKey(Plants, on_delete=models.CASCADE, related_name="reviews", verbose_name="Cây")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="plant_reviews", verbose_name="Khách hàng"
    )
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)], verbose_name="Số sao"
    )
    comment = models.TextField(blank=True, max_length=2000, verbose_name="Nhận xét")
    source = models.CharField(max_length=20, choices=Source.choices, verbose_name="Khách đã")
    is_hidden = models.BooleanField(default=False, db_index=True, verbose_name="Ẩn khỏi trang cây")

    class Meta:
        db_table = "plant_reviews"
        verbose_name = "Đánh giá cây"
        verbose_name_plural = "Đánh giá cây"
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["plant", "user"], name="one_review_per_plant_per_user")]

    def __str__(self):
        return f"{self.plant_id} · {self.rating}★"
