from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from apps.rentals.models import MaintenanceTask, RentalOrder

User = get_user_model()
URL = reverse("api_v1:rentals:admin-inbox")


class AdminInboxTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo_scenarios", stdout=StringIO())
        cls.admin = User.objects.get(email="quanly.demo@plantify.test")
        cls.customer = User.objects.get(email="khach.demo@plantify.test")

    def inbox(self, user=None):
        client = APIClient()
        client.force_authenticate(user or self.admin)
        return client.get(URL)

    def test_collects_waiting_work_with_links_and_open_order(self):
        data = self.inbox().data["data"]
        kinds = {item["kind"] for item in data["items"]}
        self.assertIn("REVIEW_ORDER", kinds)
        self.assertIn("ASSIGN_PLANTS", kinds)
        pending = RentalOrder.objects.filter(status=RentalOrder.RentalStatus.PENDING).count()
        reviews = [item for item in data["items"] if item["kind"] == "REVIEW_ORDER"]
        self.assertEqual(len(reviews), pending)
        self.assertTrue(all(item["order_id"] and item["link"] == "/admin/rentals" for item in reviews))
        # Đơn công ty phải khảo sát: được đánh dấu gấp và đứng trước việc thường.
        self.assertTrue(any(item["urgent"] for item in reviews))
        urgent = [item["urgent"] for item in data["items"]]
        self.assertEqual(urgent, sorted(urgent, reverse=True))
        self.assertEqual(data["total"], len(data["items"]))

    def test_unassigned_care_soon_shows_up(self):
        task = MaintenanceTask.objects.filter(status=MaintenanceTask.TaskStatus.SCHEDULED).order_by("scheduled_date").first()
        MaintenanceTask.objects.filter(pk=task.pk).update(staff=None)
        codes = {item["code"] for item in self.inbox().data["data"]["items"] if item["kind"] == "ASSIGN_CARE"}
        self.assertIn(task.task_code, codes)

    def test_customers_cannot_read_it(self):
        self.assertEqual(self.inbox(self.customer).status_code, 403)
