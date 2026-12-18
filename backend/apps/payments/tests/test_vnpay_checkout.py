import hashlib
import hmac
from datetime import timedelta
from urllib.parse import parse_qs, urlencode, urlsplit
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.catalog.models import Category, Plants, PlantsDetail
from apps.orders.models import PurchaseOrder
from apps.payments.models import Transaction
from apps.payments.services.vnpay import expire_unpaid_purchase_orders
from apps.payments.services.vnpay_reconciliation import RESPONSE_FIELDS, reconcile_result

TEST_SECRET = "test-only-vnpay-secret"


def checksum(text):
    return hmac.new(TEST_SECRET.encode(), text.encode(), hashlib.sha512).hexdigest()


@override_settings(
    CHECKOUT_SHIPPING_FEE_VND=25000,
    VNPAY_TMN_CODE="TESTVN01",
    VNPAY_HASH_SECRET=TEST_SECRET,
    VNPAY_PAYMENT_URL="https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
    VNPAY_RETURN_URL="https://backend.example/api/v1/payments/vnpay/return/",
    VNPAY_ORDERS_URL="https://plantify.example/orders",
)
class VnpayCheckoutTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = get_user_model().objects.create_user(email="buyer@example.com")
        cls.other_user = get_user_model().objects.create_user(email="other@example.com")
        category = Category.objects.create(name="Cây để bàn")
        plant = Plants.objects.create(category=category, name="Kim tiền")
        cls.variant = PlantsDetail.objects.create(plant=plant, sku="KT-M", sale_price=299000, stock_quantity=1)

    def make_order(self):
        buyer = APIClient()
        buyer.force_authenticate(self.user)
        response = buyer.post(reverse("api_v1:orders:checkout"), {
            "items": [{"plant_detail": self.variant.pk, "quantity": 1, "unit_price": "299000.00"}],
            "checkout_key": uuid4(), "shipping_fee": "25000.00", "payment_method": "VNPAY",
            "recipient_name": "Người nhận", "recipient_phone": "0912345678", "shipping_address": "Địa chỉ thử",
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        return response, Transaction.objects.get()

    def age_order(self, minutes=20):
        PurchaseOrder.objects.update(created_at=timezone.now() - timedelta(minutes=minutes))
        Transaction.objects.update(transaction_date=timezone.now() - timedelta(minutes=minutes))

    def buyer(self):
        api_client = APIClient()
        api_client.force_authenticate(self.user)
        return api_client

    def resume(self, payment):
        return self.buyer().post(reverse("api_v1:payments:vnpay-resume", args=[payment.purchase_order_id]))

    def stock(self):
        self.variant.refresh_from_db()
        return self.variant.stock_quantity

    def callback(self, payment, **updated):
        payload = {
            "vnp_TmnCode": "TESTVN01", "vnp_TxnRef": payment.transaction_code, "vnp_Amount": "32400000",
            "vnp_ResponseCode": "00", "vnp_TransactionStatus": "00", "vnp_OrderInfo": "Thanh toan don hang",
            **updated,
        }
        payload["vnp_SecureHash"] = checksum(urlencode(sorted(payload.items())))
        return payload

    def ipn(self, payload):
        return self.client.get(reverse("api_v1:payments:vnpay-ipn"), payload).json()["RspCode"]

    @override_settings(VNPAY_PAYMENT_URL="")
    def test_quote_disables_vnpay_without_gateway_url(self):
        response = self.client.post(reverse("api_v1:orders:cart-quote"), {
            "items": [{"plant_detail": self.variant.pk, "quantity": 1}],
        }, content_type="application/json")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["vnpay_enabled"])

    def test_checkout_signs_amount_and_reserves_stock_before_redirect(self):
        response, payment = self.make_order()
        url = urlsplit(response.data["payment_url"])
        query, signature = url.query.rsplit("&vnp_SecureHash=", 1)
        self.assertEqual(signature, checksum(query))
        self.assertEqual(parse_qs(query)["vnp_Amount"], ["32400000"])
        self.assertEqual(parse_qs(query)["vnp_TxnRef"], [payment.transaction_code])
        self.assertEqual(payment.status, Transaction.TransactionStatus.PENDING)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock_quantity, 0)

    def test_return_records_the_signed_result_once_like_the_ipn(self):
        _, payment = self.make_order()
        payload = self.callback(payment)
        returned = self.client.get(reverse("api_v1:payments:vnpay-return"), payload)
        self.assertEqual(returned.url, "https://plantify.example/orders?payment_ref=" + payment.transaction_code)
        self.assertEqual(PurchaseOrder.objects.get().status, PurchaseOrder.OrderStatus.PAID)
        self.assertEqual(self.ipn(payload), "02")
        payment.refresh_from_db()
        self.assertEqual(payment.status, Transaction.TransactionStatus.SUCCESS)

    def test_return_with_a_forged_signature_records_nothing(self):
        _, payment = self.make_order()
        forged = {**self.callback(payment), "vnp_SecureHash": "bad"}
        returned = self.client.get(reverse("api_v1:payments:vnpay-return"), forged)
        self.assertEqual(returned.url, "https://plantify.example/orders?payment_error=invalid")
        self.assertEqual(PurchaseOrder.objects.get().status, PurchaseOrder.OrderStatus.PENDING)

    def test_rejects_invalid_signature_merchant_and_amount(self):
        _, payment = self.make_order()
        forged = {**self.callback(payment), "vnp_SecureHash": "bad"}
        self.assertEqual(self.ipn(forged), "97")
        self.assertEqual(self.ipn(self.callback(payment, vnp_TmnCode="BADMERCH")), "97")
        self.assertEqual(self.ipn(self.callback(payment, vnp_Amount="1")), "04")
        self.assertEqual(PurchaseOrder.objects.get().status, PurchaseOrder.OrderStatus.PENDING)

    def test_customer_cannot_cancel_order_awaiting_vnpay(self):
        order = self.make_order()[0].data
        buyer = APIClient()
        buyer.force_authenticate(self.user)
        response = buyer.post(reverse("api_v1:orders:purchase-order-cancel", args=[order["id"]]))
        self.assertEqual(response.status_code, 409)
        self.assertEqual(PurchaseOrder.objects.get().status, PurchaseOrder.OrderStatus.PENDING)
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock_quantity, 0)

    def test_cancelled_attempt_keeps_the_order_so_the_customer_can_pay_again(self):
        _, payment = self.make_order()
        payload = self.callback(payment, vnp_ResponseCode="24", vnp_TransactionStatus="02")
        self.assertEqual(self.ipn(payload), "00")
        self.assertEqual(self.ipn(payload), "02")
        self.assertEqual(self.stock(), 0)
        self.assertEqual(PurchaseOrder.objects.get().status, PurchaseOrder.OrderStatus.PENDING)
        order = self.buyer().get(reverse("api_v1:orders:purchase-order-detail", args=[payment.purchase_order_id]))
        self.assertTrue(order.data["payment"]["can_resume"])
        self.assertEqual(self.resume(payment).status_code, 200)

    def test_cancelled_attempt_after_the_deadline_releases_the_stock(self):
        _, payment = self.make_order()
        self.age_order()
        self.assertEqual(self.ipn(self.callback(payment, vnp_ResponseCode="24", vnp_TransactionStatus="02")), "00")
        self.assertEqual(self.stock(), 1)
        self.assertEqual(PurchaseOrder.objects.get().status, PurchaseOrder.OrderStatus.CANCELLED)

    def test_only_owner_can_resume_and_each_resume_opens_a_new_reference(self):
        _, payment = self.make_order()
        url = reverse("api_v1:payments:vnpay-resume", args=[payment.purchase_order_id])
        api_client = APIClient()
        api_client.force_authenticate(self.other_user)
        self.assertEqual(api_client.post(url).status_code, 404)

        first, second = self.resume(payment), self.resume(payment)
        self.assertEqual(first.status_code, 200)
        refs = {
            parse_qs(urlsplit(response.data["payment_url"]).query)["vnp_TxnRef"][0] for response in (first, second)
        }
        self.assertEqual(len(refs), 2)
        self.assertNotIn(payment.transaction_code, refs)
        self.assertEqual(Transaction.objects.count(), 3)

        self.age_order()
        self.assertEqual(self.resume(payment).status_code, 409)

    def test_resumed_attempt_expires_with_the_order_not_later(self):
        _, payment = self.make_order()
        self.age_order(minutes=10)
        query = parse_qs(urlsplit(self.resume(payment).data["payment_url"]).query)
        order = PurchaseOrder.objects.get()
        deadline = timezone.localtime(order.created_at + timedelta(minutes=15), timezone.get_fixed_timezone(420))
        self.assertEqual(query["vnp_ExpireDate"], [deadline.strftime("%Y%m%d%H%M%S")])

    def test_payment_of_an_older_attempt_still_pays_the_order(self):
        _, first = self.make_order()
        self.resume(first)
        self.assertEqual(self.ipn(self.callback(first)), "00")
        self.assertEqual(PurchaseOrder.objects.get().status, PurchaseOrder.OrderStatus.PAID)
        order = self.buyer().get(reverse("api_v1:orders:purchase-order-detail", args=[first.purchase_order_id]))
        self.assertEqual(order.data["payment"]["status"], Transaction.TransactionStatus.SUCCESS)
        self.assertFalse(order.data["payment"]["can_resume"])
        self.assertEqual(self.resume(first).status_code, 409)

    def test_unpaid_order_is_cancelled_after_the_deadline_and_stock_returns(self):
        _, payment = self.make_order()
        self.assertEqual(expire_unpaid_purchase_orders(), 0)
        self.age_order()
        response = self.buyer().get(reverse("api_v1:orders:purchase-order-list"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(PurchaseOrder.objects.get().status, PurchaseOrder.OrderStatus.CANCELLED)
        self.assertEqual(self.stock(), 1)
        self.assertEqual(expire_unpaid_purchase_orders(), 0)

    def test_paid_and_cash_orders_are_not_expired(self):
        _, payment = self.make_order()
        self.ipn(self.callback(payment))
        self.age_order()
        self.assertEqual(expire_unpaid_purchase_orders(), 0)
        self.assertEqual(PurchaseOrder.objects.get().status, PurchaseOrder.OrderStatus.PAID)

    def test_payment_arriving_after_expiry_is_recorded_and_logged(self):
        _, payment = self.make_order()
        self.age_order()
        expire_unpaid_purchase_orders()
        with self.assertLogs("plantify", level="WARNING"):
            self.assertEqual(self.ipn(self.callback(payment)), "00")
        payment.refresh_from_db()
        self.assertEqual(payment.status, Transaction.TransactionStatus.SUCCESS)
        self.assertEqual(PurchaseOrder.objects.get().status, PurchaseOrder.OrderStatus.CANCELLED)
        self.assertEqual(self.stock(), 1)

    def test_signed_no_transaction_response_releases_only_expired_stock(self):
        _, payment = self.make_order()
        data = {
            "vnp_Command": "querydr", "vnp_TmnCode": "TESTVN01", "vnp_TxnRef": payment.transaction_code,
            "vnp_ResponseCode": "91",
        }
        data["vnp_SecureHash"] = checksum("|".join(data.get(field, "") for field in RESPONSE_FIELDS))
        self.assertEqual(reconcile_result(payment, data), "99")
        self.age_order()
        payment.refresh_from_db()
        self.assertEqual(reconcile_result(payment, data), "00")
        self.variant.refresh_from_db()
        self.assertEqual(self.variant.stock_quantity, 1)
