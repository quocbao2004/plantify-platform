from datetime import datetime, time
from io import StringIO
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.rentals.models import SchedulerRun
from apps.rentals.services.scheduler_runs import next_run_at, run_scheduled_once_today

VN = ZoneInfo("Asia/Ho_Chi_Minh")


class SchedulerRunTests(TestCase):
    def test_scheduled_run_happens_once_a_day(self):
        first = run_scheduled_once_today()
        self.assertIsNotNone(first)
        self.assertEqual(first.error, "")
        self.assertIn("invoices_issued", first.result)
        self.assertIsNone(run_scheduled_once_today())
        self.assertEqual(SchedulerRun.objects.filter(trigger=SchedulerRun.Trigger.SCHEDULE).count(), 1)

    def test_command_modes(self):
        out = StringIO()
        call_command("run_rental_scheduler", "--once-a-day", stdout=out)
        call_command("run_rental_scheduler", "--once-a-day", stdout=out)
        self.assertIn("Hôm nay đã chạy lịch tự động", out.getvalue())
        # Không kèm tham số: luôn chạy thêm một lượt thủ công.
        call_command("run_rental_scheduler", stdout=StringIO())
        self.assertEqual(SchedulerRun.objects.filter(trigger=SchedulerRun.Trigger.MANUAL).count(), 1)

    def test_a_failing_run_is_recorded(self):
        with patch(
            "apps.rentals.services.scheduler_runs.run_daily_rental_schedule_cycle", side_effect=RuntimeError("hỏng")
        ):
            run = run_scheduled_once_today()
        self.assertIn("hỏng", run.error)
        self.assertIsNotNone(run.finished_at)

    def test_next_run_is_today_or_tomorrow_in_vietnam_time(self):
        before = datetime(2026, 12, 18, 0, 1, tzinfo=VN)
        after = datetime(2026, 12, 18, 9, 0, tzinfo=VN)
        self.assertEqual(next_run_at(before, time(0, 5)), datetime(2026, 12, 18, 0, 5, tzinfo=VN))
        self.assertEqual(next_run_at(after, time(0, 5)), datetime(2026, 12, 19, 0, 5, tzinfo=VN))

    def test_admin_sees_recent_runs(self):
        admin = User.objects.create_superuser(email="admin@plantify.vn", password="Password123!", full_name="Admin")
        client = APIClient()
        client.force_authenticate(admin)
        self.assertEqual(client.post("/api/v1/rentals/admin/run-scheduler/", {}, format="json").status_code, 200)
        runs = client.get("/api/v1/rentals/admin/run-scheduler/").data["data"]
        self.assertEqual(runs[0]["trigger"], SchedulerRun.Trigger.MANUAL)
