from django.db import models

from apps.common.models.base import UUIDTimeStampedModel

from .rental_contract import RentalContract


class RentalInvoice(UUIDTimeStampedModel):
    """Hóa đơn tiền thuê một kỳ khi khách trả theo tháng (BR-12). Kỳ 1 nằm trong lần thanh toán đầu."""

    class Status(models.TextChoices):
        SCHEDULED = "SCHEDULED", "Chưa phát hành"
        ISSUED = "ISSUED", "Chờ thanh toán"
        PAID = "PAID", "Đã thanh toán"
        CANCELLED = "CANCELLED", "Đã hủy"

    contract = models.ForeignKey(
        RentalContract, on_delete=models.CASCADE, related_name="invoices", verbose_name="Hợp đồng"
    )
    invoice_code = models.CharField(max_length=40, unique=True, verbose_name="Mã hóa đơn")
    period_number = models.PositiveSmallIntegerField(verbose_name="Kỳ thứ")
    period_start = models.DateField(verbose_name="Ngày bắt đầu kỳ")
    period_end = models.DateField(verbose_name="Ngày kết thúc kỳ")
    amount = models.DecimalField(max_digits=14, decimal_places=2, verbose_name="Tiền thuê kỳ")
    issue_date = models.DateField(verbose_name="Ngày phát hành")
    due_date = models.DateField(verbose_name="Hạn thanh toán")
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.SCHEDULED, db_index=True, verbose_name="Trạng thái"
    )
    issued_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm phát hành")
    reminder_level = models.PositiveSmallIntegerField(default=0, verbose_name="Số lần đã nhắc trả chậm")
    paid_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm thanh toán")
    payment_method = models.CharField(max_length=30, blank=True, verbose_name="Cách thanh toán")
    payment_note = models.CharField(max_length=255, blank=True, verbose_name="Ghi chú thanh toán")

    class Meta:
        db_table = "rental_invoices"
        verbose_name = "Hóa đơn kỳ thuê"
        verbose_name_plural = "Hóa đơn kỳ thuê"
        ordering = ["contract", "period_number"]
        constraints = [
            models.UniqueConstraint(fields=["contract", "period_number"], name="uniq_invoice_period_per_contract")
        ]

    def __str__(self):
        return f"{self.invoice_code} ({self.get_status_display()})"
