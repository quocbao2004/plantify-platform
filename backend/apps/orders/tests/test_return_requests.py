import tempfile

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from apps.catalog.models import Category, Plants, PlantsDetail
from apps.orders.models import PurchaseOrder, PurchaseOrderDetail, ReturnRequest

Status = ReturnRequest.ReturnStatus


class ReturnRequestTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.buyer = users.create_user(email="buyer@example.com")
        cls.other_buyer = users.create_user(email="other@example.com")
        cls.staff = users.create_user(email="staff@example.com", is_staff=True)
        plant = Plants.objects.create(category=Category.objects.create(name="Cây để bàn"), name="Kim tiền")
        cls.variant = PlantsDetail.objects.create(plant=plant, sku="KT-M", sale_price=299000, stock_quantity=3)
        cls.order, cls.detail = cls.make_order(cls.buyer, "ORD-1")

    @classmethod
    def make_order(cls, user, code, status=PurchaseOrder.OrderStatus.COMPLETED):
        order = PurchaseOrder.objects.create(user=user, order_code=code, status=status, total_amount=598000)
        detail = PurchaseOrderDetail.objects.create(
            purchase_order=order, plant_detail=cls.variant, quantity=2, unit_price=299000, total_price=598000,
        )
        return order, detail

    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(self.buyer)
        self.list_url = reverse("api_v1:orders:return-request-list")

    def submit(self, **changes):
        payload = {
            "order": str(self.order.pk), "order_detail": str(self.detail.pk), "request_type": "REFUND",
            "reason": "DAMAGED_TRANSIT", "quantity": 1, "customer_notes": "Gãy cành", "proof_images": [], **changes,
        }
        return self.client.post(self.list_url, payload, format="json")

    def patch(self, pk, user, **payload):
        self.client.force_authenticate(user)
        return self.client.patch(
            reverse("api_v1:orders:return-request-detail", args=[pk]), payload, format="json",
        )

    def test_customer_submits_refund_request_and_cannot_duplicate_it(self):
        response = self.submit()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["status"], Status.PENDING)
        self.assertEqual(response.data["refund_amount"], "299000.00")
        self.assertEqual(self.submit().status_code, 400)

    def test_invalid_requests_are_rejected(self):
        other_order, other_detail = self.make_order(self.other_buyer, "ORD-2")
        open_order, open_detail = self.make_order(
            self.buyer, "ORD-3", status=PurchaseOrder.OrderStatus.DELIVERING,
        )
        cases = (
            {"order": str(other_order.pk), "order_detail": str(other_detail.pk)},
            {"order": str(open_order.pk), "order_detail": str(open_detail.pk)},
            {"order_detail": str(other_detail.pk)},
            {"order_detail": None},
            {"quantity": 0},
            {"quantity": 3},
            {"refund_amount": "1.00"},
            {"status": Status.APPROVED},
            {"proof_images": ["https://evil.example/tracker.png"]},
            {"proof_images": ["javascript:alert(1)"]},
        )
        for changes in cases:
            with self.subTest(changes=changes):
                self.assertEqual(self.submit(**changes).status_code, 400)
        self.assertFalse(ReturnRequest.objects.exists())

    def test_refunded_plants_cannot_be_claimed_again(self):
        pk = self.submit().data["id"]
        ReturnRequest.objects.filter(pk=pk).update(status=Status.COMPLETED)
        self.assertEqual(self.submit(quantity=2).status_code, 400)
        self.assertEqual(self.submit(quantity=1).status_code, 201)

    def test_customer_can_only_cancel_a_pending_request(self):
        pk = self.submit().data["id"]
        self.assertEqual(self.patch(pk, self.other_buyer, status=Status.CANCELLED).status_code, 404)
        self.assertEqual(self.patch(pk, self.buyer, quantity=99).status_code, 400)
        self.assertEqual(self.patch(pk, self.buyer, status=Status.APPROVED).status_code, 400)
        self.assertEqual(self.patch(pk, self.buyer, status=Status.CANCELLED, refund_amount=1).status_code, 400)
        self.assertEqual(self.patch(pk, self.buyer, status=Status.CANCELLED).status_code, 200)
        self.assertEqual(self.patch(pk, self.buyer, status=Status.CANCELLED).status_code, 400)
        url = reverse("api_v1:orders:return-request-detail", args=[pk])
        self.assertEqual(self.client.delete(url).status_code, 405)

    def test_admin_review_follows_the_status_flow_and_refund_limit(self):
        pk = self.submit().data["id"]
        self.assertEqual(self.patch(pk, self.staff, quantity=2).status_code, 400)
        self.assertEqual(self.patch(pk, self.staff, status=Status.COMPLETED).status_code, 400)
        self.assertEqual(self.patch(pk, self.staff, status=Status.CANCELLED).status_code, 400)
        self.assertEqual(self.patch(pk, self.staff, refund_amount=299001).status_code, 400)
        self.assertEqual(self.patch(pk, self.staff, refund_amount=-1).status_code, 400)
        approved = self.patch(pk, self.staff, status=Status.APPROVED, refund_amount=200000, admin_notes="Đồng ý")
        self.assertEqual(approved.status_code, 200, approved.data)
        self.assertEqual(self.patch(pk, self.buyer, status=Status.CANCELLED).status_code, 400)
        self.assertEqual(self.patch(pk, self.staff, status=Status.COMPLETED).status_code, 200)
        self.assertEqual(self.patch(pk, self.staff, refund_amount=0).status_code, 400)

    def test_staff_see_only_their_own_requests_with_mine(self):
        self.submit()
        self.client.force_authenticate(self.staff)
        self.assertEqual(len(self.client.get(self.list_url).data["data"]), 1)
        self.assertEqual(self.client.get(self.list_url, {"mine": "true"}).data["data"], [])

    def test_uploaded_proof_can_be_attached(self):
        url = reverse("api_v1:orders:return-proof-upload")
        with tempfile.TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            rejected = self.client.post(url, {"file": SimpleUploadedFile("x.svg", b"<svg/>")})
            self.assertEqual(rejected.status_code, 400)
            uploaded = self.client.post(url, {"file": SimpleUploadedFile("Cây.JPG", b"image")})
        self.assertEqual(uploaded.status_code, 201, uploaded.data)
        self.assertTrue(uploaded.data["url"].startswith("/media/returns/proofs/"))
        response = self.submit(proof_images=[uploaded.data["url"]])
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["proof_images"], [uploaded.data["url"]])
