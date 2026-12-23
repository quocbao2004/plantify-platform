import tempfile
from datetime import timedelta
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.common import demo_clock
from apps.rentals.models import SchedulerRun

User = get_user_model()
URL = reverse("api_v1:common:demo-clock")


class TravelToTests(TestCase):
    def test_travel_moves_today_and_model_defaults(self):
        target = timezone.now() - timedelta(days=40)
        with demo_clock.travel_to(target):
            self.assertEqual(timezone.localdate(), timezone.localtime(target).date())
            user = User.objects.create_user(email="travel@plantify.vn", password="Password123!", full_name="A")
        self.assertEqual(timezone.localtime(user.date_joined).date(), timezone.localtime(target).date())
        self.assertLess(abs(timezone.now() - demo_clock.real_now()), timedelta(seconds=1))


class DemoClockApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(email="admin-clock@plantify.vn", password="Password123!")
        cls.customer = User.objects.create_user(email="khach-clock@plantify.vn", password="Password123!")

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        demo_clock.install(Path(self.tmp.name) / "clock.json")
        self.addCleanup(self.tmp.cleanup)
        self.addCleanup(demo_clock.install, None)
        self.client = APIClient()

    @override_settings(DEMO_MODE=True)
    def test_admin_advances_and_resets_clock(self):
        real_today = timezone.localdate()
        self.client.force_authenticate(self.admin)

        response = self.client.post(URL, {"days": 3}, format="json")

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["data"]["offset_days"], 3)
        self.assertEqual(timezone.localdate(), real_today + timedelta(days=3))
        # Tua xong thì lịch tự động chạy luôn cho ngày mới.
        self.assertTrue(SchedulerRun.objects.filter(run_date=real_today + timedelta(days=3)).exists())

        response = self.client.post(URL, {"reset": True}, format="json")
        self.assertEqual(response.data["data"]["offset_days"], 0)
        self.assertEqual(timezone.localdate(), real_today)

    @override_settings(DEMO_MODE=True)
    def test_anyone_reads_clock_but_only_admin_advances(self):
        self.assertEqual(self.client.get(URL).data["data"]["enabled"], True)
        self.client.force_authenticate(self.customer)
        self.assertEqual(self.client.post(URL, {"days": 1}, format="json").status_code, 403)

    @override_settings(DEMO_MODE=False)
    def test_cannot_advance_without_demo_mode(self):
        self.client.force_authenticate(self.admin)
        response = self.client.post(URL, {"days": 1}, format="json")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["error"]["code"], "DEMO_MODE_OFF")
