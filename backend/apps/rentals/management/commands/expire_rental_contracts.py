from django.core.management.base import BaseCommand

from apps.rentals.services.contract_signing import expire_unsigned_orders


class Command(BaseCommand):
    help = "Hủy các đơn thuê đã duyệt mà khách không ký hợp đồng trong 3 ngày."

    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS(f"Đã hủy {expire_unsigned_orders()} đơn quá hạn ký."))
