from django.db import models

from apps.common.models.base import UUIDTimeStampedModel
from apps.rentals.constants.contracts import TemplateKind


class ContractTemplate(UUIDTimeStampedModel):
    """Reusable contract, page header or page footer document (editor JSON)."""

    name = models.CharField(max_length=255, verbose_name="Tên mẫu")
    kind = models.CharField(
        max_length=20,
        choices=TemplateKind.choices,
        default=TemplateKind.CONTRACT,
        db_index=True,
        verbose_name="Loại mẫu",
    )
    content = models.JSONField(default=dict, verbose_name="Nội dung")
    header = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
        verbose_name="Đầu trang",
    )
    footer = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
        verbose_name="Chân trang",
    )
    repeat_header = models.BooleanField(default=True, verbose_name="Lặp đầu trang trên mọi trang")
    repeat_footer = models.BooleanField(default=True, verbose_name="Lặp chân trang trên mọi trang")
    is_default = models.BooleanField(default=False, verbose_name="Mẫu mặc định")

    class Meta:
        db_table = "contract_templates"
        verbose_name = "Mẫu hợp đồng"
        verbose_name_plural = "Mẫu hợp đồng"
        ordering = ["kind", "-is_default", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["kind"],
                condition=models.Q(is_default=True),
                name="unique_default_contract_template_per_kind",
            ),
        ]

    def __str__(self):
        return f"{self.name} ({self.get_kind_display()})"


class LessorProfile(UUIDTimeStampedModel):
    """Store (lessor) details printed on contracts. A single row is used."""

    name = models.CharField(max_length=255, blank=True, verbose_name="Tên cửa hàng")
    address = models.CharField(max_length=500, blank=True, verbose_name="Địa chỉ")
    tax_code = models.CharField(max_length=20, blank=True, verbose_name="Mã số thuế")
    representative = models.CharField(max_length=255, blank=True, verbose_name="Người đại diện")
    position = models.CharField(max_length=100, blank=True, verbose_name="Chức vụ")
    phone = models.CharField(max_length=20, blank=True, verbose_name="Số điện thoại")
    email = models.EmailField(blank=True, verbose_name="Email")
    bank_account = models.CharField(max_length=50, blank=True, verbose_name="Số tài khoản")
    bank_name = models.CharField(max_length=255, blank=True, verbose_name="Ngân hàng")

    class Meta:
        db_table = "lessor_profiles"
        verbose_name = "Thông tin bên cho thuê"
        verbose_name_plural = "Thông tin bên cho thuê"

    def __str__(self):
        return self.name or "Bên cho thuê"
