import re
from datetime import timedelta
from io import StringIO
from smtplib import SMTPException
from unittest.mock import patch

from django.core import mail
from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APIClient

from apps.catalog.models import PlantsDetail
from apps.rentals.models import ContractSignature, RentalContract
from apps.rentals.tests.base import RentalApiTestCase


class ContractSigningTests(RentalApiTestCase):
    def setUp(self):
        super().setUp()
        self.order = self.submitted_order()
        self.admin_client = self.as_admin()
        self.admin_client.post(self.url("rental-order-approve", self.order.pk))
        self.contract = RentalContract.objects.get(rental_order=self.order)

    def version(self):
        return self.client.get(self.url("rental-contract-document", self.contract.pk)).data["version"]

    def ask_code(self, version=None, client=None):
        return (client or self.client).post(
            self.url("rental-contract-sign-code", self.contract.pk),
            {"version": version or self.version()},
            format="json",
        )

    def sign(self, code, client=None):
        return (client or self.client).post(
            self.url("rental-contract-sign", self.contract.pk),
            {"code": code},
            format="json",
            HTTP_USER_AGENT="Trình duyệt thử",
        )

    @staticmethod
    def emailed_code():
        return re.search(r"là: (\d{6})", mail.outbox[-1].body).group(1)

    def wrong_code(self):
        return "000000" if self.emailed_code() != "000000" else "111111"

    def let_resend(self):
        ContractSignature.objects.update(created_at=timezone.now() - timedelta(minutes=2))

    def pass_deadline(self):
        RentalContract.objects.filter(pk=self.contract.pk).update(sign_deadline=timezone.now())

    def test_customer_signs_with_the_emailed_code(self):
        sent = self.ask_code()
        self.assertEqual(sent.status_code, 200, sent.data)
        self.assertEqual(sent.data, {"email": "kh***@plantify.vn", "resend_in": 60})
        self.assertEqual(mail.outbox[-1].to, ["khach@plantify.vn"])
        self.assertNotIn(self.emailed_code(), ContractSignature.objects.get().code_hash)

        signed = self.sign(self.emailed_code())
        self.assertEqual(signed.status_code, 200, signed.data)
        self.order.refresh_from_db()
        self.contract.refresh_from_db()
        self.assertEqual((self.order.status, self.contract.status), ("CONTRACT_SIGNED", "ACTIVE"))
        self.assertIn("Nguyễn Văn B đã ký điện tử lúc", self.contract.signed_document["body_html"])

        proof = ContractSignature.objects.get()
        self.assertEqual(proof.signed_at, self.contract.signed_date)
        self.assertEqual((proof.ip_address, proof.user_agent), ("127.0.0.1", "Trình duyệt thử"))
        self.assertEqual(self.sign(self.emailed_code()).status_code, 409)
        self.assertEqual(self.ask_code().status_code, 409)

    def test_only_the_renting_customer_can_sign(self):
        version = self.version()
        stranger = APIClient()
        stranger.force_authenticate(self.other)
        for client in (stranger, self.admin_client):
            self.assertEqual(self.ask_code(version, client).status_code, 404)
            self.assertEqual(self.sign("123456", client).status_code, 404)
        self.assertEqual(mail.outbox, [])

    def test_code_is_dropped_after_five_wrong_tries(self):
        self.ask_code()
        right, wrong = self.emailed_code(), self.wrong_code()
        self.assertIn("còn 4 lần", str(self.sign(wrong).data))
        for _ in range(4):
            self.assertEqual(self.sign(wrong).status_code, 400)
        self.assertEqual(self.sign(right).status_code, 400)
        self.assertEqual(self.sign("12a456").status_code, 400)

        self.let_resend()
        self.ask_code()
        self.assertEqual(self.sign(self.emailed_code()).status_code, 200)

    def test_old_and_expired_codes_are_refused(self):
        self.ask_code()
        ContractSignature.objects.update(expires_at=timezone.now())
        self.assertEqual(self.sign(self.emailed_code()).status_code, 400)

        first = self.emailed_code()
        self.let_resend()
        self.ask_code()
        if first != self.emailed_code():
            self.assertEqual(self.sign(first).status_code, 400)

    def test_codes_are_not_sent_too_often(self):
        self.ask_code()
        again = self.ask_code()
        self.assertEqual((again.status_code, len(mail.outbox)), (200, 1))
        self.assertLessEqual(again.data["resend_in"], 60)
        for _ in range(4):
            self.let_resend()
            self.assertEqual(self.ask_code().status_code, 200)
        self.let_resend()
        self.assertEqual(self.ask_code().status_code, 429)
        self.assertEqual(len(mail.outbox), 5)

    def test_customer_must_read_the_version_being_signed(self):
        version = self.version()
        self.ask_code(version)
        self.admin_client.patch(
            self.url("rental-contract-detail", self.contract.pk), {"contract_code": "01/HĐ"}, format="json"
        )
        self.assertEqual(self.sign(self.emailed_code()).status_code, 409)
        self.assertEqual(self.ask_code(version).status_code, 409)
        # Bản mới thì gửi mã ngay, không phải đợi.
        self.ask_code()
        self.assertEqual(len(mail.outbox), 2)
        self.assertEqual(self.sign(self.emailed_code()).status_code, 200)

    def test_failed_email_does_not_leave_a_code_behind(self):
        with patch(
            "apps.rentals.services.contract_signing.send_mail", side_effect=SMTPException
        ), self.assertLogs("plantify", "ERROR"):
            self.assertEqual(self.ask_code().status_code, 503)
        self.assertFalse(ContractSignature.objects.exists())

    def test_cannot_sign_once_the_start_date_has_passed(self):
        RentalContract.objects.filter(pk=self.contract.pk).update(
            start_date=timezone.localdate() - timedelta(days=1)
        )
        self.assertEqual(self.ask_code().status_code, 409)

    def test_unsigned_contract_expires_after_three_days(self):
        left = self.contract.sign_deadline - timezone.now()
        self.assertAlmostEqual(left.total_seconds(), 3 * 24 * 3600, delta=60)
        call_command("expire_rental_contracts", stdout=StringIO())
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, "APPROVED")

        self.ask_code()
        PlantsDetail.objects.filter(pk=self.zz.pk).update(stock_quantity=2)
        self.assertEqual(self.quote((self.zz, 2)).status_code, 409)
        self.pass_deadline()
        self.assertEqual(self.sign(self.emailed_code()).status_code, 409)
        self.assertEqual(
            self.admin_client.patch(
                self.url("rental-contract-detail", self.contract.pk), {"status": "ACTIVE"}, format="json"
            ).status_code,
            409,
        )
        self.assertEqual(self.quote((self.zz, 2)).status_code, 200)

        call_command("expire_rental_contracts", stdout=StringIO())
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, "CANCELLED")
        self.assertIn("Quá hạn ký", self.order.cancel_reason)

    def test_opening_the_orders_also_cancels_overdue_ones(self):
        self.pass_deadline()
        listed = self.client.get(self.url("rental-order-list"), {"mine": "true"}).data["data"]
        self.assertEqual(listed[0]["status"], "CANCELLED")

    def test_signed_orders_never_expire(self):
        self.ask_code()
        self.sign(self.emailed_code())
        self.pass_deadline()
        self.client.get(self.url("rental-order-list"))
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, "CONTRACT_SIGNED")
