from django.db import models
from apps.common.models.base import UUIDTimeStampedModel
from apps.accounts.models import User
from apps.rentals.constants.orders import PaymentPlan


class RentalOrder(UUIDTimeStampedModel):
    """
    RentalOrder model representing customer plant rental requests.
    """
    class RentalStatus(models.TextChoices):
        PENDING = "PENDING", "Chờ xác nhận"
        APPROVED = "APPROVED", "Đã duyệt đơn"
        CONTRACT_SIGNED = "CONTRACT_SIGNED", "Đã ký hợp đồng"
        PAID = "PAID", "Đã thanh toán, chờ chuẩn bị cây"
        PREPARED = "PREPARED", "Đã chuẩn bị cây, chờ giao"
        HANDOVER = "HANDOVER", "Chờ khách xác nhận bàn giao"
        ACTIVE = "ACTIVE", "Đang trong kỳ thuê"
        COMPLETED = "COMPLETED", "Đã hoàn thành"
        CANCELLED = "CANCELLED", "Đã hủy"

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="rental_orders",
        verbose_name="Khách hàng",
    )
    order_code = models.CharField(
        max_length=50,
        unique=True,
        db_index=True,
        verbose_name="Mã đơn thuê",
    )
    start_date = models.DateField(verbose_name="Ngày bắt đầu thuê")
    end_date = models.DateField(verbose_name="Ngày kết thúc thuê")
    total_rental_amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=0,
        verbose_name="Tổng tiền thuê cây",
    )
    deposit_amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=0,
        verbose_name="Tiền đặt cọc",
    )
    status = models.CharField(
        max_length=20,
        choices=RentalStatus.choices,
        default=RentalStatus.PENDING,
        db_index=True,
        verbose_name="Trạng thái",
    )
    delivery_address = models.TextField(verbose_name="Địa chỉ giao cây")
    recipient_name = models.CharField(max_length=255, verbose_name="Tên người nhận")
    recipient_phone = models.CharField(max_length=20, verbose_name="Số điện thoại")
    notes = models.TextField(blank=True, verbose_name="Ghi chú đơn thuê")
    payment_plan = models.CharField(
        max_length=20,
        choices=PaymentPlan.choices,
        blank=True,
        verbose_name="Hình thức trả tiền thuê",
    )
    lessee_info = models.JSONField(default=dict, blank=True, verbose_name="Thông tin bên thuê")
    cancel_reason = models.TextField(blank=True, verbose_name="Lý do hủy")
    failed_deliveries = models.PositiveSmallIntegerField(default=0, verbose_name="Số lần giao không thành")
    last_failure_reason = models.CharField(max_length=500, blank=True, verbose_name="Lý do giao không thành gần nhất")
    survey_notes = models.TextField(blank=True, verbose_name="Ghi chú khảo sát")
    payment_deadline = models.DateTimeField(
        null=True,
        blank=True,
        db_index=True,
        verbose_name="Hạn thanh toán lần đầu",
    )

    class Meta:
        db_table = "rental_orders"
        verbose_name = "Đơn thuê cây"
        verbose_name_plural = "Đơn thuê cây"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.order_code} - {self.recipient_name} ({self.get_status_display()})"
