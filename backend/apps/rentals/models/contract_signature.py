from django.db import models

from apps.common.models.base import UUIDTimeStampedModel

from .rental_contract import RentalContract


class ContractSignature(UUIDTimeStampedModel):
    """One signing code sent to the customer; the confirmed one is the proof of signing."""

    contract = models.ForeignKey(
        RentalContract,
        on_delete=models.CASCADE,
        related_name="signatures",
        verbose_name="Hợp đồng",
    )
    email = models.EmailField(verbose_name="Email nhận mã")
    code_hash = models.CharField(max_length=64, editable=False, verbose_name="Mã đã băm")
    document_version = models.CharField(
        max_length=64,
        verbose_name="Phiên bản hợp đồng",
        help_text="Mã băm của bản hợp đồng khách đã đọc khi yêu cầu mã.",
    )
    expires_at = models.DateTimeField(verbose_name="Mã hết hạn lúc")
    failed_attempts = models.PositiveSmallIntegerField(default=0, verbose_name="Số lần nhập sai")
    signed_at = models.DateTimeField(null=True, blank=True, verbose_name="Ký lúc")
    ip_address = models.GenericIPAddressField(null=True, blank=True, verbose_name="Địa chỉ IP")
    user_agent = models.CharField(max_length=300, blank=True, verbose_name="Trình duyệt")

    class Meta:
        db_table = "rental_contract_signatures"
        verbose_name = "Xác nhận ký hợp đồng"
        verbose_name_plural = "Xác nhận ký hợp đồng"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.contract.contract_code} - {self.email}"
