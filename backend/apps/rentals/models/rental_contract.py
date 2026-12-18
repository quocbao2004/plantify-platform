from django.db import models
from apps.common.models.base import UUIDTimeStampedModel
from .contract_template import ContractTemplate
from .rental_order import RentalOrder


class RentalContract(UUIDTimeStampedModel):
    """
    RentalContract model legally binding a rental order.
    """
    class ContractStatus(models.TextChoices):
        DRAFT = "DRAFT", "Dự thảo"
        ACTIVE = "ACTIVE", "Đang hiệu lực"
        SETTLING = "SETTLING", "Đã thu hồi, đang quyết toán"
        COMPLETED = "COMPLETED", "Đã thanh lý"
        TERMINATED = "TERMINATED", "Chấm dứt trước hạn"

    rental_order = models.OneToOneField(
        RentalOrder,
        on_delete=models.CASCADE,
        related_name="contract",
        verbose_name="Đơn thuê liên kết",
    )
    contract_code = models.CharField(
        max_length=50,
        unique=True,
        db_index=True,
        verbose_name="Số hợp đồng",
    )
    signed_date = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Ngày ký kết",
    )
    sign_deadline = models.DateTimeField(
        null=True,
        blank=True,
        db_index=True,
        verbose_name="Hạn khách ký",
    )
    start_date = models.DateField(verbose_name="Ngày bắt đầu hiệu lực")
    end_date = models.DateField(verbose_name="Ngày kết thúc hiệu lực")
    total_value = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=0,
        verbose_name="Tổng giá trị hợp đồng",
    )
    deposit_amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=0,
        verbose_name="Tiền cọc giữ cây",
    )
    status = models.CharField(
        max_length=20,
        choices=ContractStatus.choices,
        default=ContractStatus.DRAFT,
        db_index=True,
        verbose_name="Trạng thái hợp đồng",
    )
    terms_and_conditions = models.TextField(blank=True, verbose_name="Điều khoản hợp đồng")
    contract_file_url = models.URLField(max_length=500, blank=True, verbose_name="File hợp đồng (PDF)")
    content = models.JSONField(default=dict, blank=True, verbose_name="Nội dung hợp đồng")
    header = models.ForeignKey(
        ContractTemplate,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
        verbose_name="Đầu trang",
    )
    footer = models.ForeignKey(
        ContractTemplate,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
        verbose_name="Chân trang",
    )
    repeat_header = models.BooleanField(default=True, verbose_name="Lặp đầu trang trên mọi trang")
    repeat_footer = models.BooleanField(default=True, verbose_name="Lặp chân trang trên mọi trang")
    lessee_info = models.JSONField(default=dict, blank=True, verbose_name="Thông tin bên thuê")
    signed_document = models.JSONField(
        null=True,
        blank=True,
        editable=False,
        verbose_name="Bản hợp đồng đã ký",
        help_text="Bản in được chốt khi ký, không đổi theo mẫu hay dữ liệu về sau.",
    )
    expiry_reminder_days = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        verbose_name="Mốc nhắc hết hạn đã gửi",
        help_text="14, 7 hoặc 3 ngày trước khi hết hạn (BR-20); trống khi chưa nhắc hoặc vừa gia hạn.",
    )

    care_suspended_at = models.DateTimeField(
        null=True, blank=True, verbose_name="Tạm ngừng chăm sóc từ (khách nợ quá 7 ngày)"
    )
    terminated_for_debt_at = models.DateTimeField(
        null=True, blank=True, verbose_name="Chấm dứt do nợ tiền thuê quá 15 ngày"
    )

    class Meta:
        db_table = "rental_contracts"
        verbose_name = "Hợp đồng thuê"
        verbose_name_plural = "Hợp đồng thuê"
        ordering = ["-created_at"]

    def __str__(self):
        return f"HĐ {self.contract_code} ({self.get_status_display()})"
