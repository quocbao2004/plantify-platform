from django.conf import settings
from django.db import models

from apps.common.models.base import UUIDTimeStampedModel

from .rental_contract import RentalContract
from .ship_plants import ShipPlants


class RentalReturn(UUIDTimeStampedModel):
    """Biên bản thu hồi (bước 7): nhân viên giao ghi tình trạng và ảnh từng cây, khách xác nhận trên web."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Chờ khách xác nhận"
        CONFIRMED = "CONFIRMED", "Đã xác nhận"
        DISPUTED = "DISPUTED", "Khách có ý kiến"
        RESOLVED = "RESOLVED", "Đã phản hồi ý kiến"

    class Condition(models.TextChoices):
        GOOD = "GOOD", "Tốt"
        NEEDS_CARE = "NEEDS_CARE", "Cần chăm sóc"
        DAMAGED = "DAMAGED", "Hư hại"
        MISSING = "MISSING", "Không còn tại nơi thuê"

    contract = models.ForeignKey(
        RentalContract, on_delete=models.CASCADE, related_name="returns", verbose_name="Hợp đồng"
    )
    shipment = models.ForeignKey(
        ShipPlants, on_delete=models.PROTECT, related_name="returns", verbose_name="Vận đơn thu hồi"
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="rental_returns",
        verbose_name="Người lập",
    )
    # [{asset, asset_code, plant_name, size, condition, photo, notes}] ghi lúc thu hồi.
    items = models.JSONField(default=list, verbose_name="Cây thu hồi")
    notes = models.TextField(blank=True, verbose_name="Ghi chú của nhân viên")
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True, verbose_name="Trạng thái"
    )
    confirm_deadline = models.DateTimeField(db_index=True, verbose_name="Hạn khách xác nhận")
    responded_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm khách phản hồi")
    auto_confirmed = models.BooleanField(default=False, verbose_name="Tự chốt khi quá hạn")
    dispute_reason = models.TextField(blank=True, verbose_name="Ý kiến của khách")
    dispute_response = models.TextField(blank=True, verbose_name="Phản hồi của quản lý")
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resolved_rental_returns",
        verbose_name="Người phản hồi",
    )
    resolved_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm phản hồi")
    ip_address = models.GenericIPAddressField(null=True, blank=True, verbose_name="Địa chỉ IP khi xác nhận")
    user_agent = models.CharField(max_length=500, blank=True, verbose_name="Trình duyệt khi xác nhận")

    class Meta:
        db_table = "rental_returns"
        verbose_name = "Biên bản thu hồi"
        verbose_name_plural = "Biên bản thu hồi"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.contract.contract_code} - {self.get_status_display()}"


class DepositSettlement(UUIDTimeStampedModel):
    """Phiếu quyết toán cọc (bước 8): hoàn lại = cọc − nợ thuê − bồi thường − phí."""

    class Status(models.TextChoices):
        REFUNDING = "REFUNDING", "Chờ hoàn cọc"
        AWAITING_PAYMENT = "AWAITING_PAYMENT", "Chờ khách trả phần thiếu"
        COMPLETED = "COMPLETED", "Đã quyết toán"

    contract = models.OneToOneField(
        RentalContract, on_delete=models.CASCADE, related_name="settlement", verbose_name="Hợp đồng"
    )
    deposit_amount = models.DecimalField(max_digits=14, decimal_places=2, verbose_name="Tổng cọc")
    rent_owed = models.DecimalField(max_digits=14, decimal_places=2, default=0, verbose_name="Tiền thuê còn nợ")
    compensation_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, verbose_name="Bồi thường"
    )
    buyout_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, verbose_name="Tiền mua lại cây cấn trừ vào cọc"
    )
    fee_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, verbose_name="Phí chấm dứt sớm / thu hồi gấp"
    )
    refund_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0, verbose_name="Số hoàn lại")
    amount_due = models.DecimalField(max_digits=14, decimal_places=2, default=0, verbose_name="Khách trả thêm")
    # [{asset_code, plant_name, amount}] các khoản bồi thường đã trừ.
    compensation_lines = models.JSONField(default=list, verbose_name="Chi tiết bồi thường")
    status = models.CharField(max_length=20, choices=Status.choices, db_index=True, verbose_name="Trạng thái")
    refund = models.OneToOneField(
        "payments.Refund",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settlement",
        verbose_name="Khoản hoàn cọc",
    )
    refund_due_date = models.DateField(null=True, blank=True, verbose_name="Hạn hoàn cọc")
    # Tài khoản khách tự khai để cửa hàng chuyển khoản tay khi VNPay không hoàn được.
    refund_bank_name = models.CharField(max_length=255, blank=True, verbose_name="Ngân hàng nhận hoàn cọc")
    refund_account_number = models.CharField(max_length=30, blank=True, verbose_name="Số tài khoản nhận hoàn cọc")
    refund_account_holder = models.CharField(max_length=255, blank=True, verbose_name="Chủ tài khoản nhận hoàn cọc")
    refund_account_updated_at = models.DateTimeField(
        null=True, blank=True, verbose_name="Lúc khách cập nhật tài khoản nhận"
    )
    payment_due_date = models.DateField(null=True, blank=True, verbose_name="Hạn khách trả phần thiếu")
    notes = models.TextField(blank=True, verbose_name="Ghi chú quyết toán")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="deposit_settlements",
        verbose_name="Người lập",
    )
    completed_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời điểm hoàn tất")

    class Meta:
        db_table = "deposit_settlements"
        verbose_name = "Phiếu quyết toán cọc"
        verbose_name_plural = "Phiếu quyết toán cọc"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.contract.contract_code} - {self.get_status_display()}"
