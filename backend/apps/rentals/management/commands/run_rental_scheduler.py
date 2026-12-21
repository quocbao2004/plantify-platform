import time as clock
from datetime import time

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.rentals.services.scheduler_runs import (
    DEFAULT_RUN_AT,
    next_run_at,
    run_manually,
    run_scheduled_once_today,
)

# Ngủ từng đoạn ngắn để Ctrl+C dừng ngay và đổi giờ máy cũng không lệch nhiều.
SLEEP_STEP_SECONDS = 60


class Command(BaseCommand):
    help = (
        "Chạy lịch hằng ngày của mảng cho thuê: hóa đơn tháng, nhắc nợ, thu hồi hết hạn, lịch chăm sóc, "
        "phân công nhân viên, tự xác nhận và nhắc hết hạn. "
        "--loop: chạy nền, mỗi ngày một lượt lúc --at (mặc định 00:05); "
        "--once-a-day: chạy nếu hôm nay chưa chạy (dùng với cron / Task Scheduler)."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--horizon-days",
            type=int,
            default=7,
            help="Số ngày tới để tự động phân công nhân viên cho lịch chăm sóc (mặc định: 7).",
        )
        parser.add_argument("--loop", action="store_true", help="Chạy nền, mỗi ngày một lượt.")
        parser.add_argument("--once-a-day", action="store_true", help="Bỏ qua nếu hôm nay đã chạy tự động.")
        parser.add_argument("--at", default=DEFAULT_RUN_AT.strftime("%H:%M"), help="Giờ chạy mỗi ngày, HH:MM.")

    def handle(self, *args, **options):
        horizon_days = max(1, int(options["horizon_days"]))
        if options["loop"]:
            self._loop(horizon_days, self._parse_at(options["at"]))
        elif options["once_a_day"]:
            self._report(run_scheduled_once_today(assign_horizon_days=horizon_days))
        else:
            self._report(run_manually(assign_horizon_days=horizon_days))

    @staticmethod
    def _parse_at(value: str) -> time:
        try:
            hour, minute = (int(part) for part in value.split(":"))
            return time(hour, minute)
        except ValueError as exc:
            raise CommandError("--at phải có dạng HH:MM, ví dụ 00:05.") from exc

    def _loop(self, horizon_days: int, at: time):
        self.stdout.write(f"Lịch cho thuê chạy nền: mỗi ngày lúc {at:%H:%M}. Ctrl+C để dừng.")
        try:
            # Máy tắt qua giờ chạy thì bật lên chạy bù ngay lượt hôm nay.
            self._report(run_scheduled_once_today(assign_horizon_days=horizon_days))
            while True:
                wake = next_run_at(timezone.now(), at)
                self.stdout.write(f"Lượt kế tiếp: {wake:%d/%m/%Y %H:%M}.")
                while timezone.now() < wake:
                    clock.sleep(min(SLEEP_STEP_SECONDS, max((wake - timezone.now()).total_seconds(), 1)))
                self._report(run_scheduled_once_today(assign_horizon_days=horizon_days))
        except KeyboardInterrupt:
            self.stdout.write("Đã dừng lịch chạy nền.")

    def _report(self, run):
        if run is None:
            self.stdout.write("Hôm nay đã chạy lịch tự động, bỏ qua.")
            return
        if run.error:
            self.stderr.write(self.style.ERROR(f"Lượt chạy lỗi: {run.error}"))
            return
        result = run.result
        self.stdout.write(
            self.style.SUCCESS(
                f"[{timezone.localtime(run.finished_at):%d/%m/%Y %H:%M}] "
                f"Tạo {result['returns_created']} vận đơn thu hồi, "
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
