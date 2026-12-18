from datetime import timedelta
from decimal import Decimal
from io import BytesIO

from django.utils import timezone
from openpyxl import load_workbook

from apps.payments.models import Transaction
from apps.rentals.models import RentalBuyout, RentalInvoice, RentalOrder
from apps.rentals.tests.test_extensions import ExtensionTestCase
from apps.rentals.tests.test_invoices import MONTHLY, make_monthly


class RentalReportTests(ExtensionTestCase):
    """2 Kim tiền trả theo tháng: kỳ đầu 292.500đ, cọc, phí giao; thêm một hóa đơn tháng đã trả."""

    def setUp(self):
        super().setUp()
        self.invoices = make_monthly(self)
        first = Transaction.objects.create(
            user=self.order.user,
            rental_contract=self.contract,
            transaction_code="RT-REPORT-1",
            amount=Decimal("1"),
            transaction_type=Transaction.TransactionType.RENTAL_DEPOSIT,
            payment_method=Transaction.PaymentMethod.VNPAY,
            status=Transaction.TransactionStatus.SUCCESS,
        )
        self.first = first
        RentalInvoice.objects.filter(pk=self.invoices[0].pk).update(status=RentalInvoice.Status.PAID)
        Transaction.objects.create(
            user=self.order.user,
            rental_contract=self.contract,
            rental_invoice=self.invoices[0],
            transaction_code="RT-REPORT-2",
            amount=MONTHLY,
            transaction_type=Transaction.TransactionType.RENTAL_INVOICE,
            payment_method=Transaction.PaymentMethod.VNPAY,
            status=Transaction.TransactionStatus.SUCCESS,
        )
        # Đang chờ thanh toán thì chưa tính.
        Transaction.objects.create(
            user=self.order.user,
            rental_contract=self.contract,
            transaction_code="RT-REPORT-3",
            amount=Decimal("999999"),
            transaction_type=Transaction.TransactionType.RENTAL_RECURRING,
            payment_method=Transaction.PaymentMethod.VNPAY,
        )
        RentalBuyout.objects.create(
            contract=self.contract,
            buyout_code="ML-REPORT",
            amount=Decimal("386250"),
            payment_choice=RentalBuyout.PaymentChoice.DEPOSIT,
            status=RentalBuyout.Status.COMPLETED,
            completed_at=timezone.now(),
        )

    def report(self, **params):
        return self.admin_client.get(self.url("rental-report"), params)

    def test_money_is_split_by_kind(self):
        response = self.report()
        self.assertEqual(response.status_code, 200, response.data)
        data = response.data["data"]
        revenue = {row["key"]: Decimal(row["amount"]) for row in data["revenue"]}
        self.assertEqual(revenue["first_rent"], MONTHLY)
        self.assertEqual(revenue["monthly_invoices"], MONTHLY)
        self.assertEqual(revenue["buyouts"], Decimal("386250"))
        self.assertEqual(revenue["extensions"], 0)
        self.assertGreater(revenue["delivery_fees"], 0)
        self.assertEqual(Decimal(data["revenue_total"]), sum(revenue.values()))
        deposits = {row["key"]: Decimal(row["amount"]) for row in data["deposits"]}
        self.assertEqual(deposits["deposits_received"], RentalOrder.objects.get(pk=self.order.pk).deposit_amount)
        this_month = f"{timezone.localdate():%Y-%m}"
        month = next(row for row in data["monthly"] if row["month"] == this_month)
        self.assertEqual(Decimal(month["revenue"]), Decimal(data["revenue_total"]))
        self.assertEqual(len(data["monthly"]), 12)

    def test_outside_the_range_counts_nothing(self):
        long_ago = timezone.localdate() - timedelta(days=400)
        data = self.report(**{"from": str(long_ago), "to": str(long_ago + timedelta(days=10))}).data["data"]
        self.assertEqual(Decimal(data["revenue_total"]), 0)

    def test_bad_range_is_refused(self):
        today = timezone.localdate()
        self.assertEqual(self.report(**{"from": str(today), "to": str(today - timedelta(days=1))}).status_code, 400)

    def test_operations_and_overdue(self):
        RentalInvoice.objects.filter(pk=self.invoices[1].pk).update(
            status=RentalInvoice.Status.ISSUED, due_date=timezone.localdate() - timedelta(days=2)
        )
        data = self.report().data["data"]
        self.assertEqual(data["operations"]["contracts_active"], 1)
        self.assertEqual(data["operations"]["overdue_invoices"], 1)
        self.assertEqual(data["overdue"][0]["days_overdue"], 2)
        self.assertEqual(data["top_plants"][0]["quantity"], 2)

    def test_excel_export(self):
        response = self.admin_client.get(self.url("rental-report-export"))
        self.assertEqual(response.status_code, 200)
        self.assertIn("attachment", response["Content-Disposition"])
        book = load_workbook(BytesIO(response.content))
        self.assertEqual(book.sheetnames, ["Tổng quan", "Theo tháng", "Hợp đồng", "Hóa đơn quá hạn", "Cây thuê nhiều"])
        overview = book["Tổng quan"]
        labels = [row[0].value for row in overview.iter_rows()]
        self.assertIn("Tổng doanh thu cho thuê", labels)
        self.assertEqual(book["Cây thuê nhiều"]["C2"].value, 2)

    def test_admin_only(self):
        self.assertEqual(self.client.get(self.url("rental-report")).status_code, 403)
        self.assertEqual(self.client.get(self.url("rental-report-export")).status_code, 403)
