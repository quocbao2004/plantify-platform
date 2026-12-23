from decimal import Decimal
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from apps.rentals.models import RentalOrder

User = get_user_model()
DEMO = "[Demo kịch bản]"


class PaymentScheduleTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo_scenarios", stdout=StringIO())
        cls.person = User.objects.get(email="khach.demo@plantify.test")

    def schedule(self, order, user=None):
        client = APIClient()
        client.force_authenticate(user or order.user)
        response = client.get(reverse("api_v1:rentals:rental-payment-schedule", args=[order.pk]))
        return response

    def order(self, status, plan):
        return RentalOrder.objects.get(
            user=self.person, status=status, payment_plan=plan, notes__startswith=DEMO
        )

    def test_signed_monthly_order_lists_first_payment_due_then_every_month(self):
        order = self.order(RentalOrder.RentalStatus.CONTRACT_SIGNED, "MONTHLY")
        data = self.schedule(order).data["data"]
        kinds = [item["kind"] for item in data["items"]]

        self.assertEqual(data["items"][0]["kind"], "FIRST")
        self.assertEqual(data["items"][0]["status"], "DUE")
        self.assertIsNotNone(data["items"][0]["due_date"])
        months = [item for item in data["items"] if item["kind"] == "INVOICE"]
        self.assertTrue(months)
        self.assertTrue(all(item["status"] == "UPCOMING" and item["due_date"] for item in months))
        self.assertEqual([item["period"] for item in months], list(range(2, len(months) + 2)))
        self.assertEqual(kinds[-1], "DEPOSIT_REFUND")
        owed = sum(Decimal(item["amount"]) for item in data["items"] if item["kind"] != "DEPOSIT_REFUND")
        self.assertEqual(Decimal(data["remaining_total"]), owed)

    def test_active_monthly_contract_uses_its_invoices_and_marks_first_payment_paid(self):
        order = self.order(RentalOrder.RentalStatus.ACTIVE, "MONTHLY")
        items = self.schedule(order).data["data"]["items"]

        self.assertIn(items[0]["status"], ("PAID", "ON_DELIVERY"))
        invoices = [item for item in items if item["kind"] == "INVOICE"]
        self.assertTrue(invoices)
        self.assertTrue(all(item["code"] for item in invoices))

    def test_only_the_owner_can_read_it(self):
        order = self.order(RentalOrder.RentalStatus.CONTRACT_SIGNED, "MONTHLY")
        stranger = User.objects.get(email="congty.demo@plantify.test")
        self.assertEqual(self.schedule(order, stranger).status_code, 404)
