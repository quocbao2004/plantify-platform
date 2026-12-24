from uuid import uuid4

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from apps.catalog.models import Category, Plants, PlantsDetail
from apps.orders.models import PurchaseOrder, PurchaseOrderDetail, ReturnRequest
from apps.orders.services.checkout import update_order_status
from apps.payments.models import Refund, Transaction

OrderStatus = PurchaseOrder.OrderStatus
Status = ReturnRequest.ReturnStatus


class CancelRequestTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.buyer = users.create_user(email="buyer@example.com")
        cls.other = users.create_user(email="other@example.com")
        cls.admin = users.create_user(email="admin@example.com", role="ADMIN", is_staff=True)
        plant = Plants.objects.create(category=Category.objects.create(name="Cây để bàn"), name="Kim tiền")
        cls.variant = PlantsDetail.objects.create(plant=plant, sku="KT-M", sale_price=299000, stock_quantity=3)

    def setUp(self):
        self.client = APIClient()

    def make_order(self, *, paid=True, status=None):
        order = PurchaseOrder.objects.create(
            user=self.buyer, order_code=f"PL-{uuid4().hex[:8]}", checkout_key=uuid4(), total_amount=618000,
            status=status or (OrderStatus.PAID if paid else OrderStatus.PROCESSING),
        )
        PurchaseOrderDetail.objects.create(
            purchase_order=order, plant_detail=self.variant, quantity=2, unit_price=299000, total_price=598000,
        )
        Transaction.objects.create(
            user=self.buyer, purchase_order=order, transaction_code=uuid4().hex, amount=618000,
            payment_method="VNPAY" if paid else "CASH", status="SUCCESS" if paid else "PENDING",
        )
        return order

    def submit(self, order, user=None, **changes):
        self.client.force_authenticate(user or self.buyer)
        return self.client.post(
            reverse("api_v1:orders:return-request-list"),
            {"order": str(order.pk), "request_type": "CANCEL_ORDER", "reason": "CHANGED_MIND", **changes},
            format="json",
        )

    def review(self, pk, **payload):
        self.client.force_authenticate(self.admin)
        return self.client.patch(reverse("api_v1:orders:admin-return-detail", args=[pk]), payload, format="json")

    def test_approving_a_paid_order_cancels_it_and_records_the_refund(self):
        order = self.make_order()
        created = self.submit(order)
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data["refund_amount"], "618000.00")
        self.assertEqual(self.submit(order).status_code, 400)
        order.refresh_from_db()
        self.assertEqual(order.status, OrderStatus.PAID)

        pk = created.data["id"]
        approved = self.review(pk, status=Status.APPROVED)
        self.assertEqual(approved.status_code, 200, approved.data)
        self.assertEqual(approved.data["status"], Status.APPROVED)
        order.refresh_from_db()
        self.variant.refresh_from_db()
        refund = Refund.objects.get()
        self.assertEqual(order.status, OrderStatus.CANCELLED)
        self.assertEqual(self.variant.stock_quantity, 5)
        self.assertEqual((refund.amount, refund.status), (618000, Refund.RefundStatus.APPROVED))
        self.assertEqual(order.transactions.get().status, "SUCCESS")

        self.assertEqual(self.review(pk, status=Status.REJECTED).status_code, 400)
        self.assertEqual(self.review(pk, status=Status.COMPLETED).status_code, 400)
        self.assertEqual(
            self.review(pk, status=Status.COMPLETED, resolution_action="BANK_TRANSFER").status_code, 400
        )

        self.client.force_authenticate(self.buyer)
        account = {"bank_name": "Vietcombank", "account_number": "0123 456 789", "account_holder": "nguyen van a"}
        account_url = reverse("api_v1:orders:cancel-refund-account", args=[pk])
        saved = self.client.put(account_url, account, format="json")
        self.assertEqual(saved.status_code, 200, saved.data)
        self.assertEqual(saved.data["refund"]["account_number"], "0123456789")

        manual_url = reverse("api_v1:orders:cancel-refund-manual", args=[pk])
        self.assertEqual(self.client.post(manual_url, {"receipt_image": "x"}, format="json").status_code, 403)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.post(manual_url, {}, format="json").status_code, 400)
        done = self.client.post(manual_url, {"receipt_image": "/media/bienlai.jpg"}, format="json")
        self.assertEqual(done.status_code, 200, done.data)
        self.assertEqual(done.data["status"], Status.COMPLETED)
        refund.refresh_from_db()
        self.assertEqual((refund.status, refund.method), (Refund.RefundStatus.COMPLETED, "BANK_TRANSFER"))
        self.assertIsNotNone(refund.processed_at)

    def test_unpaid_cod_order_needs_no_refund(self):
        order = self.make_order(paid=False)
        approved = self.review(self.submit(order).data["id"], status=Status.APPROVED)
        self.assertEqual(approved.data["status"], Status.COMPLETED)
        order.refresh_from_db()
        self.variant.refresh_from_db()
        self.assertEqual(order.status, OrderStatus.CANCELLED)
        self.assertEqual(self.variant.stock_quantity, 5)
        self.assertFalse(Refund.objects.exists())

    def test_delivery_waits_for_the_decision(self):
        order = self.make_order()
        pk = self.submit(order).data["id"]
        self.assertFalse(update_order_status(order.pk, OrderStatus.DELIVERING))
        self.assertEqual(self.review(pk, status=Status.REJECTED, admin_notes="Cây đã đóng gói").status_code, 200)
        self.assertTrue(update_order_status(order.pk, OrderStatus.DELIVERING))
        self.assertEqual(self.submit(order).status_code, 400)

    def test_invalid_requests_are_rejected(self):
        order = self.make_order()
        self.assertEqual(self.submit(order, user=self.other).status_code, 400)
        self.assertEqual(self.submit(order, reason="DAMAGED_TRANSIT").status_code, 400)
        self.assertEqual(self.submit(order, refund_amount="1.00").status_code, 400)
        for status in (OrderStatus.PENDING, OrderStatus.DELIVERING, OrderStatus.COMPLETED):
            with self.subTest(status=status):
                self.assertEqual(self.submit(self.make_order(status=status)).status_code, 400)
        self.assertFalse(ReturnRequest.objects.exists())
