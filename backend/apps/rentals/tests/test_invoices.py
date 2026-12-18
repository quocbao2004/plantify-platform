from datetime import timedelta
from decimal import Decimal

from django.core import mail
from django.utils import timezone

from apps.payments.models import Transaction
from apps.rentals.constants.orders import PaymentPlan
from apps.rentals.models import MaintenanceTask, RentalContract, RentalInvoice, RentalOrder, ShipPlants
from apps.rentals.services.care_scheduler import run_daily_rental_schedule_cycle
from apps.rentals.services.invoices import (
    billing_periods,
    ensure_invoice_schedule,
    issue_due_invoices,
    process_overdue_invoices,
    rent_owed,
)
from apps.rentals.tests.test_extensions import ExtensionTestCase
from apps.rentals.tests.test_returns import RecallTestCase
from apps.rentals.utils.rental_periods import rental_end_date

Status = RentalInvoice.Status
MONTHLY = Decimal("292500")  # 2 Kim tiền 150.000đ/tháng, giảm 2,5% khi trả theo tháng 3 tháng.


def make_monthly(test, end=None, total=MONTHLY * 3):
    """Biến hợp đồng của fixture (trả trước 3 tháng) thành trả theo tháng rồi lập lịch hóa đơn."""
    contract = test.contract
    end = end or rental_end_date(contract.start_date, 3)
    RentalOrder.objects.filter(pk=test.order.pk).update(payment_plan=PaymentPlan.MONTHLY, end_date=end)
    RentalContract.objects.filter(pk=contract.pk).update(total_value=total, end_date=end)
    contract.refresh_from_db()
    contract.invoices.all().delete()
    return ensure_invoice_schedule(contract)


class InvoiceTestCase(ExtensionTestCase):
    def setUp(self):
        super().setUp()
        self.invoices = make_monthly(self)
        mail.outbox = []

    def issue(self, invoice, due=None):
        """Đưa hóa đơn về hạn `due` (mặc định hôm nay) và phát hành."""
        due = due or timezone.localdate()
        RentalInvoice.objects.filter(pk=invoice.pk).update(due_date=due, issue_date=due - timedelta(days=5))
        issue_due_invoices(today=due - timedelta(days=5))
        invoice.refresh_from_db()
        return invoice


class ScheduleTests(InvoiceTestCase):
    def test_invoices_start_at_the_second_month_and_add_up_to_the_contract(self):
        start = self.contract.start_date
        self.assertEqual([i.period_number for i in self.invoices], [2, 3])
        second = self.invoices[0]
        self.assertEqual(second.period_start, rental_end_date(start, 1) + timedelta(days=1))
        self.assertEqual(second.period_end, rental_end_date(start, 2))
        self.assertEqual(second.due_date, second.period_start)
        self.assertEqual(second.issue_date, second.period_start - timedelta(days=5))
        self.assertEqual(second.status, Status.SCHEDULED)
        self.assertEqual([i.amount for i in self.invoices], [MONTHLY, MONTHLY])
        self.assertEqual(MONTHLY + sum(i.amount for i in self.invoices), self.contract.total_value)

    def test_leftover_days_make_a_shorter_last_invoice(self):
        # 2 tháng 10 ngày: dưới 3 tháng nên không giảm giá; 10 ngày = 300.000 × 10/30.
        end = rental_end_date(self.contract.start_date, 2) + timedelta(days=10)
        invoices = make_monthly(self, end=end, total=Decimal("700000"))
        self.assertEqual([(i.period_number, i.amount) for i in invoices], [(2, Decimal("300000")), (3, Decimal("100000"))])
        self.assertEqual(invoices[-1].period_end, end)

    def test_prepaid_contracts_get_no_invoice(self):
        RentalOrder.objects.filter(pk=self.order.pk).update(payment_plan=PaymentPlan.PREPAID)
        self.contract.refresh_from_db()
        self.assertEqual(billing_periods(self.contract), [])

    def test_schedule_is_made_once(self):
        self.assertEqual(len(ensure_invoice_schedule(self.contract)), 2)
        self.assertEqual(self.contract.invoices.count(), 2)

    def test_customer_sees_the_schedule(self):
        order = self.client.get(self.url("rental-order-list")).data["data"][0]
        listed = order["contract"]["invoices"]
        self.assertEqual([row["period_number"] for row in listed], [2, 3])
        self.assertEqual(listed[0]["status"], Status.SCHEDULED)


class IssueTests(InvoiceTestCase):
    def test_issued_five_days_before_the_period_with_an_email(self):
        invoice = self.invoices[0]
        self.assertEqual(issue_due_invoices(today=invoice.issue_date - timedelta(days=1)), 0)
        self.assertEqual(issue_due_invoices(today=invoice.issue_date), 1)
        invoice.refresh_from_db()
        self.assertEqual(invoice.status, Status.ISSUED)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(invoice.invoice_code, mail.outbox[0].body)
        self.assertIn("292.500 đ", mail.outbox[0].body)
        # Chạy lại không gửi lần nữa.
        self.assertEqual(issue_due_invoices(today=invoice.issue_date), 0)


class PaymentTests(InvoiceTestCase):
    def pay_invoice(self, invoice, client=None):
        return (client or self.client).post(self.url("invoice-pay", invoice.pk))

    def test_not_payable_before_it_is_issued(self):
        self.assertEqual(self.pay_invoice(self.invoices[0]).status_code, 409)

    def test_customer_pays_by_vnpay(self):
        invoice = self.issue(self.invoices[0])
        response = self.pay_invoice(invoice)
        self.assertEqual(response.status_code, 200, response.data)
        payment = Transaction.objects.get(transaction_type=Transaction.TransactionType.RENTAL_INVOICE)
        self.assertEqual((payment.amount, payment.rental_invoice_id), (MONTHLY, invoice.pk))

        self.assertEqual(self.ipn(payment), "00")
        invoice.refresh_from_db()
        self.assertEqual(invoice.status, Status.PAID)
        self.assertEqual(invoice.payment_method, Transaction.PaymentMethod.VNPAY)
        self.assertEqual(self.pay_invoice(invoice).status_code, 409)

    def test_only_the_customer_of_the_contract_can_pay(self):
        invoice = self.issue(self.invoices[0])
        self.assertEqual(self.pay_invoice(invoice, client=self.carer_client).status_code, 404)

    def test_admin_records_a_bank_transfer(self):
        invoice = self.issue(self.invoices[0])
        response = self.admin_client.post(
            self.url("invoice-record-payment", invoice.pk), {"method": "BANK_TRANSFER", "note": "VCB 123"}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["data"]["status"], Status.PAID)
        self.assertTrue(
            Transaction.objects.filter(
                rental_invoice=invoice, status=Transaction.TransactionStatus.SUCCESS, payment_method="BANK_TRANSFER"
            ).exists()
        )
        self.assertEqual(
            self.client.post(self.url("invoice-record-payment", invoice.pk), {"method": "CASH"}, format="json").status_code,
            403,
        )


class OverdueTests(InvoiceTestCase):
    def setUp(self):
        super().setUp()
        self.invoice = self.issue(self.invoices[0])
        mail.outbox = []

    def run_on(self, days_late):
        return process_overdue_invoices(today=self.invoice.due_date + timedelta(days=days_late))

    def test_reminders_on_the_first_and_third_day(self):
        self.assertEqual(self.run_on(0)["reminders_sent"], 0)
        self.assertEqual(self.run_on(1)["reminders_sent"], 1)
        self.assertEqual(self.run_on(2)["reminders_sent"], 0)
        self.assertEqual(self.run_on(3)["reminders_sent"], 1)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.reminder_level, 2)
        self.assertEqual(len(mail.outbox), 2)
        self.assertIn("quá hạn 3 ngày", mail.outbox[1].body)

    def test_admin_sees_overdue_invoices_to_call(self):
        RentalInvoice.objects.filter(pk=self.invoice.pk).update(due_date=timezone.localdate() - timedelta(days=3))
        rows = self.admin_client.get(self.url("invoice-list"), {"status": "OVERDUE"}).data["data"]
        self.assertEqual([row["invoice_code"] for row in rows], [self.invoice.invoice_code])
        self.assertEqual(rows[0]["days_overdue"], 3)
        self.assertTrue(rows[0]["needs_call"])

    def test_care_stops_after_seven_days_and_resumes_once_paid(self):
        RentalInvoice.objects.filter(pk=self.invoice.pk).update(due_date=timezone.localdate() - timedelta(days=7))
        self.assertEqual(process_overdue_invoices()["care_suspended"], 1)
        self.contract.refresh_from_db()
        self.assertIsNotNone(self.contract.care_suspended_at)
        MaintenanceTask.objects.filter(pk=self.task.pk).update(scheduled_date=timezone.now())
        blocked = self.check(self.plants[0])
        self.assertEqual(blocked.status_code, 409)
        self.assertIn("tạm ngừng chăm sóc", str(blocked.data))

        self.client.post(self.url("invoice-pay", self.invoice.pk))
        self.ipn(Transaction.objects.get(rental_invoice=self.invoice))
        self.contract.refresh_from_db()
        self.assertIsNone(self.contract.care_suspended_at)
        self.assertEqual(self.check(self.plants[0]).status_code, 200)

    def test_contract_ends_after_fifteen_days_and_the_plants_are_collected(self):
        RentalInvoice.objects.filter(pk=self.invoice.pk).update(due_date=timezone.localdate() - timedelta(days=15))
        result = run_daily_rental_schedule_cycle()
        self.assertEqual(result["contracts_terminated_for_debt"], 1)
        self.contract.refresh_from_db()
        self.assertIsNotNone(self.contract.terminated_for_debt_at)
        self.assertEqual(self.contract.end_date, timezone.localdate())
        self.assertTrue(
            ShipPlants.objects.filter(rental_contract=self.contract, ship_type=ShipPlants.ShipType.RETURN).exists()
        )
        # Kỳ chưa phát hành bị hủy; kỳ đã phát hành mà chưa trả là nợ.
        self.assertEqual(RentalInvoice.objects.get(pk=self.invoices[1].pk).status, Status.CANCELLED)
        self.assertEqual(rent_owed(self.contract), MONTHLY)
        self.assertFalse(self.contract.maintenance_tasks.filter(status=MaintenanceTask.TaskStatus.SCHEDULED).exists())
        self.assertTrue(any("Chấm dứt hợp đồng" in m.subject for m in mail.outbox))


class SettlementTests(RecallTestCase):
    def test_unpaid_rent_comes_off_the_deposit(self):
        make_monthly(self)
        RentalContract.objects.filter(pk=self.contract.pk).update(end_date=timezone.localdate() - timedelta(days=1))
        invoice = self.contract.invoices.first()
        RentalInvoice.objects.filter(pk=invoice.pk).update(status=Status.ISSUED)
        self.recall()
        self.confirm()
        self.assertEqual(self.settle().status_code, 200)
        settlement = self.settlement()
        self.assertEqual(settlement.rent_owed, invoice.amount)
        self.assertEqual(settlement.refund_amount, self.order.deposit_amount - invoice.amount)
        # Đã trừ vào cọc thì không trả hóa đơn được nữa.
        self.assertEqual(self.client.post(self.url("invoice-pay", invoice.pk)).status_code, 409)
