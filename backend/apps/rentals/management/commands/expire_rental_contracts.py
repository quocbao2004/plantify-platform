from django.core.management.base import BaseCommand

from apps.rentals.services.contract_signing import expire_unsigned_orders
from apps.rentals.services.first_payment import expire_unpaid_orders


class Command(BaseCommand):
    help = "Hủy đơn thuê không ký hợp đồng trong 3 ngày hoặc không thanh toán trong 48 giờ sau khi ký."

    def handle(self, *args, **options):
        unsigned, unpaid = expire_unsigned_orders(), expire_unpaid_orders()
        self.stdout.write(self.style.SUCCESS(f"Đã hủy {unsigned} đơn quá hạn ký, {unpaid} đơn quá hạn thanh toán."))
