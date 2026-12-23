from decimal import Decimal
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from apps.rentals.models import RentalInvoice, RentalOrder

User = get_user_model()
URL = reverse("api_v1:rentals:customer-overview")


class CustomerOverviewTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo_scenarios", stdout=StringIO())
        cls.person = User.objects.get(email="khach.demo@plantify.test")
        cls.company = User.objects.get(email="congty.demo@plantify.test")

    def overview(self, user):
        client = APIClient()
        client.force_authenticate(user)
        response = client.get(URL)
        self.assertEqual(response.status_code, 200, response.data)
        return response.data["data"]

    def test_lists_what_the_customer_must_do_with_deadlines_and_tabs(self):
        data = self.overview(self.person)
        kinds = {todo["kind"]: todo for todo in data["todos"]}

        self.assertEqual(kinds["SIGN_CONTRACT"]["tab"], "contract")
        self.assertIsNotNone(kinds["SIGN_CONTRACT"]["deadline"])
        self.assertGreater(Decimal(kinds["PAY_FIRST"]["amount"]), 0)
        self.assertIn("CONFIRM_HANDOVER", kinds)
        self.assertEqual(kinds["CONFIRM_CARE"]["tab"], "care")
        # Việc có hạn đứng trước việc không có hạn.
        deadlines = [todo["deadline"] for todo in data["todos"]]
        self.assertEqual(deadlines, sorted(deadlines, key=lambda d: (d is None, d or "")))

    def test_summary_counts_active_rentals_and_held_deposit(self):
        summary = self.overview(self.person)["summary"]
        active = RentalOrder.objects.filter(user=self.person, status=RentalOrder.RentalStatus.ACTIVE)
        self.assertEqual(summary["active_rentals"], active.count())
        self.assertEqual(Decimal(summary["deposit_held"]), sum(o.deposit_amount for o in active))
        self.assertGreater(Decimal(summary["spent_this_year"]), 0)
        self.assertIsNotNone(summary["next_care_date"])

    def test_issued_invoice_becomes_a_payment_todo(self):
        invoice = RentalInvoice.objects.filter(contract__rental_order__user=self.person).first()
        invoice.status = RentalInvoice.Status.ISSUED
        invoice.save(update_fields=["status"])

        data = self.overview(self.person)
        todo = next(t for t in data["todos"] if t["kind"] == "PAY_INVOICE")
        self.assertEqual(todo["target_id"], str(invoice.pk))
        self.assertGreaterEqual(Decimal(data["summary"]["amount_due"]), invoice.amount)

    def test_only_own_orders(self):
        data = self.overview(self.company)
        self.assertEqual(data["todos"], [])
        self.assertEqual(data["summary"]["rentals_in_progress"], 1)
