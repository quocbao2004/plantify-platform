import hashlib
import hmac
from datetime import timedelta
from decimal import Decimal
from io import StringIO
from unittest.mock import patch
from urllib.parse import parse_qs, urlencode, urlsplit

from django.core.management import call_command
from django.db import transaction
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone

from apps.payments.models import Transaction
from apps.rentals.models import RentalContract, RentalOrder
from apps.rentals.services.contracts import change_contract_status
from apps.rentals.services.first_payment import choose_cod, first_payment_for
from apps.rentals.tests.base import RentalApiTestCase

TEST_SECRET = "test-only-vnpay-secret"


def checksum(text):
    return hmac.new(TEST_SECRET.encode(), text.encode(), hashlib.sha512).hexdigest()


@override_settings(
    VNPAY_TMN_CODE="TESTVN01",
    VNPAY_HASH_SECRET=TEST_SECRET,
    VNPAY_PAYMENT_URL="https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
    VNPAY_QUERY_URL="https://sandbox.vnpayment.vn/merchant_webapi/api/transaction",
    VNPAY_RETURN_URL="https://backend.example/api/v1/payments/vnpay/return/",
    VNPAY_ORDERS_URL="https://plantify.example/orders",
)
class FirstPaymentTests(RentalApiTestCase):
    def signed_order(self, **overrides):
        response = self.submit(**overrides)
        self.assertEqual(response.status_code, 201, response.data)
        order = RentalOrder.objects.get(pk=response.data["id"])
        self.as_admin().post(self.url("rental-order-approve", order.pk))
        RentalContract.objects.filter(rental_order=order).update(status=RentalContract.ContractStatus.ACTIVE)
        RentalOrder.objects.filter(pk=order.pk).update(
            status=RentalOrder.RentalStatus.CONTRACT_SIGNED,
            payment_deadline=timezone.now() + timedelta(hours=48),
        )
        return RentalOrder.objects.get(pk=order.pk)

    def pay(self, order, client=None):
        return (client or self.client).post(self.url("rental-order-pay", order.pk))

    def callback(self, payment, **updated):
        payload = {
            "vnp_TmnCode": "TESTVN01",
            "vnp_TxnRef": payment.transaction_code,
            "vnp_Amount": str(int(payment.amount * 100)),
            "vnp_ResponseCode": "00",
            "vnp_TransactionStatus": "00",
            **updated,
        }
        payload["vnp_SecureHash"] = checksum(urlencode(sorted(payload.items())))
        return payload

    def ipn(self, payload):
        return self.client.get(reverse("api_v1:payments:vnpay-ipn"), payload).json()["RspCode"]

    def listed(self, order):
        rows = self.client.get(self.url("rental-order-list")).data["data"]
        return next(row for row in rows if row["id"] == str(order.pk))

    def test_prepaid_pays_deposit_whole_rent_and_delivery(self):
        order = self.signed_order()
        amounts = first_payment_for(order)
        # 2 cây Kim tiền 150.000đ x 3 tháng, giảm 5%; cọc 2 x 180.000đ; tiền thuê < 1 triệu nên tính phí giao Quận 3 (20k).
        self.assertEqual(amounts.rent, Decimal("855000"))
        self.assertEqual(amounts.deposit, Decimal("360000"))
        self.assertEqual(amounts.delivery_fee, Decimal("20000"))
        self.assertEqual(self.listed(order)["first_payment"]["total"], "1235000.00")

    def test_agreed_cod_amount_survives_a_delivery_fee_change(self):
        order = self.signed_order()
        choose_cod(order)
        with patch("apps.rentals.services.first_payment.delivery_fee_for", return_value=Decimal("150000")):
            first = self.listed(order)["first_payment"]
        self.assertEqual(Decimal(first["total"]), Transaction.objects.get().amount)
        self.assertEqual(Decimal(first["delivery_fee"]), Decimal("20000"))

    def test_monthly_pays_only_the_first_month(self):
        order = self.signed_order(payment_plan="MONTHLY", total_rental_amount="877500")
        amounts = first_payment_for(order)
        self.assertEqual(amounts.rent, Decimal("292500"))  # 300.000đ giảm 2,5%
        self.assertEqual(amounts.total, Decimal("292500") + amounts.deposit + amounts.delivery_fee)

    def test_customer_pays_by_vnpay_and_order_waits_for_delivery(self):
        order = self.signed_order()
        response = self.pay(order)
        self.assertEqual(response.status_code, 200, response.data)
        query = parse_qs(urlsplit(response.data["payment_url"]).query)
        payment = Transaction.objects.get(transaction_code=query["vnp_TxnRef"][0])
        self.assertEqual(query["vnp_Amount"], ["123500000"])
        self.assertEqual(query["vnp_TxnRef"], [payment.transaction_code])
        self.assertEqual(payment.transaction_type, Transaction.TransactionType.RENTAL_DEPOSIT)

        # VNPay không nhận lại mã đã mở, nên mỗi lần bấm là một giao dịch mới.
        again = parse_qs(urlsplit(self.pay(order).data["payment_url"]).query)
        self.assertNotEqual(again["vnp_TxnRef"], query["vnp_TxnRef"])
        self.assertEqual(Transaction.objects.filter(rental_contract=order.contract).count(), 2)

        self.assertEqual(self.ipn(self.callback(payment)), "00")
        order.refresh_from_db()
        self.assertEqual(order.status, RentalOrder.RentalStatus.PAID)
        self.assertTrue(self.listed(order)["first_payment"]["paid_at"])
        self.assertEqual(self.ipn(self.callback(payment)), "02")
        self.assertEqual(self.pay(order).status_code, 409)

    def test_only_the_customer_pays_a_signed_unexpired_order(self):
        order = self.signed_order()
        stranger = self.as_admin()
        stranger.force_authenticate(self.other)
        self.assertEqual(self.pay(order, stranger).status_code, 404)

        RentalOrder.objects.filter(pk=order.pk).update(status=RentalOrder.RentalStatus.APPROVED)
        self.assertEqual(self.pay(order).status_code, 409)

    def test_wrong_amount_and_signature_are_refused(self):
        order = self.signed_order()
        self.pay(order)
        payment = Transaction.objects.get()
        self.assertEqual(self.ipn(self.callback(payment, vnp_Amount="100")), "04")
        forged = self.callback(payment)
        forged["vnp_SecureHash"] = "0" * 128
        self.assertEqual(self.ipn(forged), "97")
        order.refresh_from_db()
        self.assertEqual(order.status, RentalOrder.RentalStatus.CONTRACT_SIGNED)

    def test_cancelled_payment_lets_the_customer_try_again(self):
        order = self.signed_order()
        self.pay(order)
        payment = Transaction.objects.get()
        self.ipn(self.callback(payment, vnp_ResponseCode="24", vnp_TransactionStatus="02"))
        payment.refresh_from_db()
        self.assertEqual(payment.status, Transaction.TransactionStatus.CANCELLED)
        self.assertEqual(self.pay(order).status_code, 200)
        self.assertEqual(Transaction.objects.count(), 2)

    def test_unpaid_order_is_cancelled_after_48_hours_and_releases_plants(self):
        order = self.signed_order()
        RentalOrder.objects.filter(pk=order.pk).update(payment_deadline=timezone.now())
        self.assertEqual(self.listed(order)["status"], "CANCELLED")
        order.refresh_from_db()
        self.assertEqual(order.cancel_reason, "Quá hạn thanh toán lần đầu (48 giờ).")
        self.assertEqual(order.contract.status, RentalContract.ContractStatus.TERMINATED)
        self.assertEqual(self.pay(order).status_code, 409)
        quote = self.quote((self.zz, 1))
        self.assertEqual(quote.data["items"][0]["available_quantity"], 10)

    def test_open_vnpay_session_delays_the_cancellation(self):
        order = self.signed_order()
        self.pay(order)
        RentalOrder.objects.filter(pk=order.pk).update(payment_deadline=timezone.now())
        call_command("expire_rental_contracts", stdout=StringIO())
        order.refresh_from_db()
        self.assertEqual(order.status, RentalOrder.RentalStatus.CONTRACT_SIGNED)

        Transaction.objects.update(transaction_date=timezone.now() - timedelta(minutes=16))
        out = StringIO()
        call_command("expire_rental_contracts", stdout=out)
        self.assertIn("1 đơn quá hạn thanh toán", out.getvalue())
        order.refresh_from_db()
        self.assertEqual(order.status, RentalOrder.RentalStatus.CANCELLED)

    def test_paid_order_still_holds_its_plants(self):
        order = self.signed_order()
        RentalOrder.objects.filter(pk=order.pk).update(status=RentalOrder.RentalStatus.PAID)
        self.assertEqual(self.quote((self.zz, 1)).data["items"][0]["available_quantity"], 8)

    def test_signed_return_page_records_the_payment_without_ipn(self):
        order = self.signed_order()
        self.pay(order)
        payment = Transaction.objects.get()
        response = self.client.get(reverse("api_v1:payments:vnpay-return"), self.callback(payment))
        self.assertEqual(response.status_code, 302)
        self.assertEqual(
            response["Location"],
            f"https://plantify.example/orders?tab=RENTALS&rental_payment={payment.transaction_code}",
        )
        order.refresh_from_db()
        self.assertEqual(order.status, RentalOrder.RentalStatus.PAID)
        # IPN tới sau không ghi nhận lần nữa.
        self.assertEqual(self.ipn(self.callback(payment)), "02")

    def test_forged_return_page_changes_nothing(self):
        order = self.signed_order()
        self.pay(order)
        forged = self.callback(Transaction.objects.get())
        forged["vnp_SecureHash"] = "0" * 128
        response = self.client.get(reverse("api_v1:payments:vnpay-return"), forged)
        self.assertIn("payment_error=invalid", response["Location"])
        order.refresh_from_db()
        self.assertEqual(order.status, RentalOrder.RentalStatus.CONTRACT_SIGNED)

    def test_signing_sets_the_48_hour_deadline(self):
        order = self.submitted_order()
        self.as_admin().post(self.url("rental-order-approve", order.pk))
        contract = RentalContract.objects.get(rental_order=order)
        before = timezone.now()
        with transaction.atomic():
            change_contract_status(contract, RentalContract.ContractStatus.ACTIVE)
        order.refresh_from_db()
        self.assertEqual(order.status, RentalOrder.RentalStatus.CONTRACT_SIGNED)
        self.assertGreaterEqual(order.payment_deadline, before + timedelta(hours=48))

    def test_choose_cod_after_opening_vnpay_cancels_pending_vnpay(self):
        order = self.signed_order()
        pay_res = self.pay(order)
        self.assertEqual(pay_res.status_code, 200)
        vnpay_tx = Transaction.objects.get(
            rental_contract=order.contract,
            payment_method=Transaction.PaymentMethod.VNPAY,
        )
        self.assertEqual(vnpay_tx.status, Transaction.TransactionStatus.PENDING)

        cod_res = self.client.post(self.url("rental-order-cod", order.pk))
        self.assertEqual(cod_res.status_code, 200)
        vnpay_tx.refresh_from_db()
        self.assertEqual(vnpay_tx.status, Transaction.TransactionStatus.CANCELLED)
        cod_tx = Transaction.objects.get(
            rental_contract=order.contract,
            payment_method=Transaction.PaymentMethod.CASH,
        )
        self.assertEqual(cod_tx.status, Transaction.TransactionStatus.PENDING)
        order.refresh_from_db()
        self.assertEqual(order.status, RentalOrder.RentalStatus.PAID)
