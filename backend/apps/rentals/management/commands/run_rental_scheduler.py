from django.core.management.base import BaseCommand
from apps.rentals.services.care_scheduler import run_daily_rental_schedule_cycle


class Command(BaseCommand):
    help = "Chạy chu kỳ sinh lịch chăm sóc định kỳ, thu hồi hết hạn và tự động phân công nhân viên."

    def add_arguments(self, parser):
        parser.add_argument(
            "--horizon-days",
            type=int,
            default=7,
            help="Số ngày tới để tự động phân công nhân viên cho lịch chăm sóc (mặc định: 7).",
        )

    def handle(self, *args, **options):
        horizon_days = max(1, int(options["horizon_days"]))
        result = run_daily_rental_schedule_cycle(assign_horizon_days=horizon_days)
        self.stdout.write(
            self.style.SUCCESS(
                f"Đã chạy lịch tự động: tạo {result['returns_created']} vận đơn thu hồi, "
                f"sinh {result['tasks_generated']} lịch chăm sóc, "
                f"phân công {result['shipments_assigned']}/{result['shipments_processed']} vận đơn, "
                f"phân công {result['maintenance_assigned']}/{result['maintenance_processed']} lịch chăm sóc, "
                f"tự xác nhận {result['reports_auto_confirmed']} phiếu chăm sóc, "
                f"tự chốt {result['returns_auto_confirmed']} biên bản thu hồi, "
                f"gửi {result['expiry_reminders_sent']} email nhắc hết hạn, "
                f"phát hành {result['invoices_issued']} hóa đơn tháng, "
                f"nhắc {result['invoice_reminders_sent']} hóa đơn quá hạn, "
                f"tạm ngừng chăm sóc {result['contracts_care_suspended']} và "
                f"chấm dứt {result['contracts_terminated_for_debt']} hợp đồng do nợ."
            )
        )
