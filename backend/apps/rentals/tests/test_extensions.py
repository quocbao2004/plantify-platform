from datetime import timedelta
from decimal import Decimal
from urllib.parse import urlencode

from django.core import mail
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone

from apps.payments.models import Transaction
from apps.rentals.models import MaintenanceTask, RentalContract, RentalExtension, RentalOrder, ShipPlants
from apps.rentals.services.care_scheduler import ensure_return_shipment_for_expired_contract, run_daily_rental_schedule_cycle
from apps.rentals.services.extensions import send_expiry_reminders
from apps.rentals.utils.rental_periods import rental_end_date
from apps.rentals.tests.test_care_visits import CareVisitTestCase
from apps.rentals.tests.test_first_payment import TEST_SECRET, checksum

Status = RentalExtension.Status


@override_settings(
    VNPAY_TMN_CODE="TESTVN01",
    VNPAY_HASH_SECRET=TEST_SECRET,
    VNPAY_PAYMENT_URL="https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
    VNPAY_QUERY_URL="https://sandbox.vnpayment.vn/merchant_webapi/api/transaction",
    VNPAY_RETURN_URL="https://backend.example/api/v1/payments/vnpay/return/",
    VNPAY_ORDERS_URL="https://plantify.example/orders",
)
class ExtensionTestCase(CareVisitTestCase):
    """An active rental with two Kim tiền (150.000đ/tháng each) ending in 10 days."""

    def setUp(self):
        super().setUp()
        self.end = timezone.localdate() + timedelta(days=10)
        RentalContract.objects.filter(pk=self.contract.pk).update(end_date=self.end)
        RentalOrder.objects.filter(pk=self.order.pk).update(end_date=self.end)
        self.contract.refresh_from_db()

    def ask(self, months=1, client=None):
        return (client or self.client).post(
            self.url("rental-contract-extensions", self.contract.pk), {"months": months, "note": "Thuê tiếp"}, format="json"
        )

    def approve(self, extension):
        return self.admin_client.post(self.url("extension-approve", extension.pk))

    def pay(self):
        return self.client.post(self.url("rental-contract-extension-pay", self.contract.pk))

    def ipn(self, payment, **updated):
        payload = {
            "vnp_TmnCode": "TESTVN01",
            "vnp_TxnRef": payment.transaction_code,
            "vnp_Amount": str(int(payment.amount * 100)),
            "vnp_ResponseCode": "00",
            "vnp_TransactionStatus": "00",
            **updated,
        }
        payload["vnp_SecureHash"] = checksum(urlencode(sorted(payload.items())))
        return self.client.get(reverse("api_v1:payments:vnpay-ipn"), payload).json()["RspCode"]


class RequestTests(ExtensionTestCase):
    def test_customer_selects_dates_and_receives_prorated_quote(self):
        start = self.end + timedelta(days=3)
        end = start + timedelta(days=6)
        url = self.url("rental-contract-extensions", self.contract.pk)
        dates = {"start_date": str(start), "end_date": str(end)}
        quote = self.client.get(url, dates)
        self.assertEqual(quote.status_code, 200, quote.data)
        self.assertEqual(quote.data["months"], 0)
        self.assertEqual(quote.data["days"], 7)
        self.assertEqual(quote.data["amount"], Decimal("70000"))
        response = self.client.post(url, dates, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        extension = RentalExtension.objects.get()
        self.assertEqual(extension.start_date, start)
        self.assertEqual(extension.new_end_date, end)
        self.assertEqual(extension.amount, Decimal("70000"))

    def test_date_range_rejects_overlap_and_short_terms(self):
        url = self.url("rental-contract-extensions", self.contract.pk)
        for start, end in (
            (self.end, self.end + timedelta(days=10)),
            (self.end + timedelta(days=1), self.end + timedelta(days=3)),
        ):
            response = self.client.post(url, {"start_date": str(start), "end_date": str(end)}, format="json")
            self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(RentalExtension.objects.exists())

    def test_date_range_uses_full_month_discount(self):
        start = self.end + timedelta(days=1)
        end = rental_end_date(start, 3)
        quote = self.client.get(self.url("rental-contract-extensions", self.contract.pk), {
            "start_date": str(start), "end_date": str(end),
        })
        self.assertEqual(quote.data["months"], 3)
        self.assertEqual(quote.data["days"], 0)
        self.assertEqual(quote.data["amount"], Decimal("855000"))

    def test_customer_sees_options_at_the_locked_price(self):
        data = self.client.get(self.url("rental-contract-extensions", self.contract.pk)).data
        options = {o["months"]: Decimal(o["amount"]) for o in data["options"]}
        self.assertEqual(options[1], Decimal("300000"))
        # 3 tháng trả trước giảm 5%.
        self.assertEqual(options[3], Decimal("855000"))
        self.assertEqual(data["request_deadline"], self.end - timedelta(days=3))

    def test_customer_asks_to_extend(self):
        response = self.ask(3)
        self.assertEqual(response.status_code, 201, response.data)
        extension = RentalExtension.objects.get()
        self.assertEqual(extension.status, Status.PENDING)
        self.assertEqual(extension.previous_end_date, self.end)
        self.assertGreater(extension.new_end_date, self.end + timedelta(days=85))

    def test_too_late_within_three_days_of_the_end(self):
        RentalContract.objects.filter(pk=self.contract.pk).update(end_date=timezone.localdate() + timedelta(days=2))
        self.assertEqual(self.ask().status_code, 400)

    def test_one_open_request_at_a_time(self):
        self.ask()
        self.assertEqual(self.ask().status_code, 409)

    def test_only_listed_lengths(self):
        self.assertEqual(self.ask(months=2).status_code, 400)

    def test_another_customer_cannot_ask(self):
        self.client.force_authenticate(self.other)
        self.assertEqual(self.ask().status_code, 403)


class ReviewTests(ExtensionTestCase):
    def setUp(self):
        super().setUp()
        self.ask()
        self.extension = RentalExtension.objects.get()

    def test_manager_approves(self):
        response = self.approve(self.extension)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["data"]["status"], Status.APPROVED)
        self.assertEqual(self.approve(self.extension).status_code, 409)

    def test_manager_rejects_with_a_reason(self):
        url = self.url("extension-reject", self.extension.pk)
        self.assertEqual(self.admin_client.post(url, {"reason": " "}, format="json").status_code, 400)
        response = self.admin_client.post(url, {"reason": "Hết cây cùng loại"}, format="json")
        self.assertEqual(response.data["data"]["status"], Status.REJECTED)

    def test_only_admin_reviews(self):
        self.assertEqual(self.client.post(self.url("extension-approve", self.extension.pk)).status_code, 403)

    def test_cannot_pay_before_approval(self):
        self.assertEqual(self.pay().status_code, 409)

    def test_unreviewed_request_lapses_after_the_end(self):
        RentalExtension.objects.filter(pk=self.extension.pk).update(previous_end_date=timezone.localdate() - timedelta(days=1))
        run_daily_rental_schedule_cycle()
        self.extension.refresh_from_db()
        self.assertEqual(self.extension.status, Status.EXPIRED)


class PaymentTests(ExtensionTestCase):
    def setUp(self):
        super().setUp()
        self.ask()
        self.extension = RentalExtension.objects.get()
        self.approve(self.extension)

    def test_customer_pays_and_the_term_moves_on(self):
        self.contract.maintenance_tasks.all().delete()
        response = self.pay()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn("vpcpay.html", response.data["payment_url"])
        payment = Transaction.objects.get(transaction_type=Transaction.TransactionType.RENTAL_RECURRING)
        self.assertEqual(payment.amount, Decimal("300000"))

        self.assertEqual(self.ipn(payment), "00")
        self.extension.refresh_from_db()
        self.assertEqual(self.extension.status, Status.PAID)
        self.contract.refresh_from_db()
        self.assertEqual(self.contract.end_date, self.extension.new_end_date)
        self.assertEqual(RentalOrder.objects.get(pk=self.order.pk).end_date, self.extension.new_end_date)
        # Lịch chăm sóc tiếp cho kỳ mới.
        self.assertTrue(
            self.contract.maintenance_tasks.filter(scheduled_date__date__gt=self.end).exists()
        )

    def test_order_lists_each_term_once_extended(self):
        listed = lambda: self.client.get(self.url("rental-order-list")).data["data"][0]["terms"]
        self.assertEqual(listed(), [])
        self.pay()
        self.ipn(Transaction.objects.get(transaction_type=Transaction.TransactionType.RENTAL_RECURRING))
        first, extended = listed()
        self.assertEqual(str(first["end_date"]), str(self.end))
        self.assertIsNone(first["months"])
        self.assertEqual(Decimal(first["amount"]), Decimal(self.order.total_rental_amount))
        self.assertEqual(extended["months"], 1)
        self.assertEqual(str(extended["start_date"]), str(self.end + timedelta(days=1)))
        self.assertEqual(str(extended["end_date"]), str(self.extension.new_end_date))
        self.assertEqual(Decimal(extended["amount"]), Decimal("300000"))

    def test_new_term_care_continues_from_the_last_visit(self):
        """Lượt đầu kỳ mới cách lượt cuối kỳ cũ đúng một chu kỳ (14 ngày), không bị hở."""
        self.contract.maintenance_tasks.all().delete()
        last = timezone.now() + timedelta(days=1)
        MaintenanceTask.objects.create(
            rental_contract=self.contract,
            task_code="MT-LAST",
            task_type=MaintenanceTask.TaskType.PERIODIC_CARE,
            title="Lượt cuối kỳ cũ",
            scheduled_date=last,
        )
        self.pay()
        self.ipn(Transaction.objects.get(transaction_type=Transaction.TransactionType.RENTAL_RECURRING))
        first_new = (
            self.contract.maintenance_tasks.filter(task_type=MaintenanceTask.TaskType.PERIODIC_CARE)
            .exclude(task_code="MT-LAST")
            .order_by("scheduled_date")
            .first()
        )
        gap = (timezone.localdate(first_new.scheduled_date) - timezone.localdate(last)).days
        # 14 ngày, cộng tối đa 1 ngày nếu rơi vào Chủ nhật.
        self.assertIn(gap, (14, 15))

    def test_paying_cancels_the_return_already_booked(self):
        RentalContract.objects.filter(pk=self.contract.pk).update(end_date=timezone.localdate())
        RentalExtension.objects.filter(pk=self.extension.pk).update(previous_end_date=timezone.localdate())
        self.contract.refresh_from_db()
        ensure_return_shipment_for_expired_contract(self.contract)
        self.pay()
        self.ipn(Transaction.objects.get(transaction_type=Transaction.TransactionType.RENTAL_RECURRING))
        self.assertEqual(
            ShipPlants.objects.get(ship_type=ShipPlants.ShipType.RETURN).status, ShipPlants.ShipStatus.CANCELLED
        )

    def test_failed_payment_changes_nothing(self):
        self.pay()
        payment = Transaction.objects.get(transaction_type=Transaction.TransactionType.RENTAL_RECURRING)
        self.assertEqual(self.ipn(payment, vnp_ResponseCode="24", vnp_TransactionStatus="02"), "00")
        self.extension.refresh_from_db()
        self.assertEqual(self.extension.status, Status.APPROVED)
        self.contract.refresh_from_db()
        self.assertEqual(self.contract.end_date, self.end)

    def test_no_payment_after_the_last_day(self):
        RentalContract.objects.filter(pk=self.contract.pk).update(end_date=timezone.localdate() - timedelta(days=1))
        RentalExtension.objects.filter(pk=self.extension.pk).update(
            previous_end_date=timezone.localdate() - timedelta(days=1)
        )
        self.assertEqual(self.pay().status_code, 409)


class ReminderTests(ExtensionTestCase):
    def test_reminders_at_14_7_and_3_days_once_each(self):
        self.assertEqual(send_expiry_reminders(self.end - timedelta(days=15)), 0)
        self.assertEqual(send_expiry_reminders(self.end - timedelta(days=14)), 1)
        self.assertEqual(send_expiry_reminders(self.end - timedelta(days=13)), 0)
        self.assertEqual(send_expiry_reminders(self.end - timedelta(days=7)), 1)
        self.assertEqual(send_expiry_reminders(self.end - timedelta(days=3)), 1)
        self.assertEqual(send_expiry_reminders(self.end - timedelta(days=1)), 0)
        self.assertEqual(len(mail.outbox), 3)
        self.assertIn(self.contract.contract_code, mail.outbox[0].subject)
        self.assertEqual(mail.outbox[0].to, ["khach@plantify.vn"])

    def test_a_late_start_sends_only_the_nearest_reminder(self):
        self.assertEqual(send_expiry_reminders(self.end - timedelta(days=5)), 1)
        self.assertEqual(send_expiry_reminders(self.end - timedelta(days=4)), 0)

    def test_no_reminder_while_an_extension_is_open(self):
        self.ask()
        self.assertEqual(send_expiry_reminders(self.end - timedelta(days=7)), 0)

    def test_paid_extension_restarts_the_reminders(self):
        send_expiry_reminders(self.end - timedelta(days=14))
        self.contract.refresh_from_db()
        self.assertEqual(self.contract.expiry_reminder_days, 14)
        self.ask()
        self.approve(RentalExtension.objects.get())
        self.pay()
        self.ipn(Transaction.objects.get(transaction_type=Transaction.TransactionType.RENTAL_RECURRING))
        self.contract.refresh_from_db()
        self.assertIsNone(self.contract.expiry_reminder_days)
