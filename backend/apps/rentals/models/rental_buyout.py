from django.conf import settings
from django.db import models

from apps.common.models.base import UUIDTimeStampedModel

from .rental_contract import RentalContract


class RentalBuyout(UUIDTimeStampedModel):
    """Khách mua lại một số cây đang thuê (BR-22); cây thuộc về khách và ngừng chăm sóc."""

    class Status(models.TextChoices):
        PENDING_PAYMENT = "PENDING_PAYMENT", "Chờ thanh toán"
        COMPLETED = "COMPLETED", "Đã mua lại"
        CANCELLED = "CANCELLED", "Đã hủy"

    class PaymentChoice(models.TextChoices):
        VNPAY = "VNPAY", "Thanh toán qua VNPay"
        DEPOSIT = "DEPOSIT", "Cấn trừ vào tiền cọc"

    contract = models.ForeignKey(
        RentalContract, on_delete=models.CASCADE, related_name="buyouts", verbose_name="Hợp đồng"
    )
    buyout_code = models.CharField(max_length=40, unique=True, verbose_name="Mã mua lại")
    items = models.JSONField(default=list, verbose_name="Cây mua lại và cách tính giá")
    amount = models.DecimalField(max_digits=14, decimal_places=2, verbose_name="Tổng tiền mua lại")
    payment_choice = models.CharField(max_length=20, choices=PaymentChoice.choices, verbose_name="Cách thanh toán")
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.PENDING_PAYMENT, db_index=True, verbose_name="Trạng thái"
    )
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+",
        verbose_name="Người yêu cầu",
    )
    completed_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm hoàn tất")

    class Meta:
        db_table = "rental_buyouts"
        verbose_name = "Mua lại cây thuê"
        verbose_name_plural = "Mua lại cây thuê"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.buyout_code} ({self.get_status_display()})"
