from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.rentals.constants.contracts import SAMPLE_LESSOR
from apps.rentals.models import LessorProfile, RentalContract
from apps.rentals.services.contract_documents import render_saved_contract
from apps.rentals.services.vietnamese_text import format_date_long

User = get_user_model()


class ContractLessorTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo_scenarios", stdout=StringIO())
        cls.admin = User.objects.get(email="quanly.demo@plantify.test")
        cls.draft = RentalContract.objects.get(status=RentalContract.ContractStatus.DRAFT)

    def body(self, contract):
        return render_saved_contract(contract)["body_html"]

    def test_lessor_details_are_printed_instead_of_blanks(self):
        body = self.body(self.draft)
        for name in ("address", "tax_code", "representative", "bank_account"):
            self.assertIn(SAMPLE_LESSOR[name], body)

    def test_unsigned_contract_is_dated_today(self):
        body = self.body(self.draft)
        self.assertIn(format_date_long(timezone.localdate()), body)
        self.assertNotIn("ngày ...... tháng", body)

    def test_signature_block_names_both_parties_and_the_approval_day(self):
        body = self.body(self.draft)
        signatures = body[body.index("ĐẠI DIỆN BÊN A"):]
        self.assertIn(SAMPLE_LESSOR["representative"], signatures)
        self.assertIn("Đã duyệt ngày", signatures)
        self.assertIn(self.draft.lessee_info["name"], signatures)

    def test_admin_is_told_which_fields_are_still_samples_or_empty(self):
        client = APIClient()
        client.force_authenticate(self.admin)
        url = reverse("api_v1:rentals:lessor-profile")
        data = client.get(url).data
        data = data.get("data", data)
        self.assertIn("tax_code", data["sample_fields"])
        self.assertEqual(data["missing_fields"], [])

        LessorProfile.objects.update(tax_code="", address="Địa chỉ thật")
        data = client.get(url).data
        data = data.get("data", data)
        self.assertIn("tax_code", data["missing_fields"])
        self.assertNotIn("address", data["sample_fields"])
