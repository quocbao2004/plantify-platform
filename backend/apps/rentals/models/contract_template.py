from django.db import models
from apps.common.models.base import UUIDTimeStampedModel


class ContractTemplate(UUIDTimeStampedModel):
    """
    Reusable dynamic document template for plant rental contracts.
    """

    name = models.CharField(max_length=255, verbose_name="Tên mẫu tài liệu")
    description = models.TextField(blank=True, default="", verbose_name="Mô tả")
    content_html = models.TextField(verbose_name="Nội dung mẫu hợp đồng (HTML + {{biến}})")
    header_text = models.CharField(
        max_length=255,
        blank=True,
        default="",
        verbose_name="Đầu trang (Header)",
    )
    footer_text = models.CharField(
        max_length=255,
        blank=True,
        default="",
        verbose_name="Chân trang (Footer)",
    )
    repeat_header_footer = models.BooleanField(
        default=True,
        verbose_name="Lặp lại đầu/chân trang trên mọi trang",
    )
    is_default = models.BooleanField(
        default=False,
        db_index=True,
        verbose_name="Mẫu mặc định",
    )

    class Meta:
        db_table = "contract_templates"
        verbose_name = "Mẫu hợp đồng thuê"
        verbose_name_plural = "Mẫu hợp đồng thuê"
        ordering = ["-is_default", "-updated_at"]

    def __str__(self):
        return self.name
