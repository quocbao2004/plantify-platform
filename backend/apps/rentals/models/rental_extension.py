from django.conf import settings
from django.db import models

from apps.common.models.base import UUIDTimeStampedModel

from .rental_contract import RentalContract


class RentalExtension(UUIDTimeStampedModel):
    """Yêu cầu gia hạn hợp đồng (BR-21): khách gửi, quản lý duyệt, khách trả tiền kỳ mới qua VNPay."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Chờ duyệt gia hạn"
        APPROVED = "APPROVED", "Đã duyệt, chờ thanh toán"
        PAID = "PAID", "Đã gia hạn"
        REJECTED = "REJECTED", "Từ chối gia hạn"
        EXPIRED = "EXPIRED", "Quá hạn thanh toán"

    contract = models.ForeignKey(
        RentalContract, on_delete=models.CASCADE, related_name="extensions", verbose_name="Hợp đồng"
    )
    months = models.PositiveSmallIntegerField(verbose_name="Số tháng gia hạn")
    previous_end_date = models.DateField(verbose_name="Ngày kết thúc cũ")
    start_date = models.DateField(null=True, blank=True, verbose_name="Ngày bắt đầu gia hạn")
    new_end_date = models.DateField(verbose_name="Ngày kết thúc mới")
    amount = models.DecimalField(max_digits=14, decimal_places=2, verbose_name="Tiền thuê kỳ gia hạn")
    customer_note = models.TextField(blank=True, verbose_name="Ghi chú của khách")
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True, verbose_name="Trạng thái"
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_extensions",
        verbose_name="Người duyệt",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm duyệt")
    reject_reason = models.TextField(blank=True, verbose_name="Lý do từ chối")
    paid_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm thanh toán")

    class Meta:
        db_table = "rental_extensions"
        verbose_name = "Gia hạn hợp đồng thuê"
        verbose_name_plural = "Gia hạn hợp đồng thuê"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.contract.contract_code} +{self.months} tháng ({self.get_status_display()})"
