from django.core.management.base import BaseCommand

from apps.payments.services.vnpay import expire_unpaid_purchase_orders


class Command(BaseCommand):
    help = "Hủy đơn mua VNPay không thanh toán trong 15 phút sau khi đặt và trả lại tồn kho."

    def handle(self, *args, **options):
        cancelled = expire_unpaid_purchase_orders()
        self.stdout.write(self.style.SUCCESS(f"Đã hủy {cancelled} đơn mua quá hạn thanh toán VNPay."))
