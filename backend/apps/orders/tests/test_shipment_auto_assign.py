from datetime import timedelta
from decimal import Decimal
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.constants.choices import UserRole
from apps.accounts.models import Staff
from apps.catalog.models import Category, Plants, PlantsDetail
from apps.orders.models import PurchaseOrder, PurchaseOrderDetail
from apps.orders.services.checkout import update_order_status
from apps.payments.models import Transaction
from apps.rentals.models import ShipPlants

User = get_user_model()


@override_settings(CHECKOUT_SHIPPING_FEE_VND=20000)
class ShipmentAutoAssignTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(
            email="admin-ship@plantify.vn", password="Password123!", full_name="Admin Ship"
        )
        cls.buyer = User.objects.create_user(
            email="buyer-ship@plantify.vn", password="Password123!", full_name="Người Mua", phone="0902000001"
        )
        cls.shipper_q1_user = User.objects.create_user(
            email="shipper-q1@plantify.vn",
            password="Password123!",
            full_name="Shipper Q1",
            phone="0902000011",
            role=UserRole.DELIVERY,
            is_staff=True,
        )
        cls.shipper_q1 = Staff.objects.create(
            user=cls.shipper_q1_user,
            staff_code="NV-SHIP-Q1",
            service_areas=["Quận 1"],
            max_daily_tasks=5,
            is_available=True,
        )

        cls.shipper_q7_user = User.objects.create_user(
            email="shipper-q7@plantify.vn",
            password="Password123!",
            full_name="Shipper Q7",
            phone="0902000012",
            role=UserRole.DELIVERY,
            is_staff=True,
        )
        cls.shipper_q7 = Staff.objects.create(
            user=cls.shipper_q7_user,
            staff_code="NV-SHIP-Q7",
            service_areas=["Quận 7"],
            max_daily_tasks=5,
            is_available=True,
        )

        category = Category.objects.create(name="Cây nội thất")
        plant = Plants.objects.create(category=category, name="Bàng Singapore")
        cls.variant = PlantsDetail.objects.create(
            plant=plant, sku="BS-L", size="L", sale_price=500000, stock_quantity=10
        )

    def setUp(self):
        self.client = APIClient()

    def _create_processing_checkout_order(self, address: str) -> PurchaseOrder:
        order = PurchaseOrder.objects.create(
            user=self.buyer,
            checkout_key=uuid4(),
            order_code=f"PL-{uuid4().hex[:8].upper()}",
            total_amount=Decimal("520000.00"),
            shipping_fee=Decimal("20000.00"),
            status=PurchaseOrder.OrderStatus.PROCESSING,
            shipping_address=address,
            recipient_name="Khách Nhận",
            recipient_phone="0909111222",
        )
        PurchaseOrderDetail.objects.create(
            purchase_order=order,
            plant_detail=self.variant,
            quantity=1,
            unit_price=Decimal("500000.00"),
            total_price=Decimal("500000.00"),
        )
        Transaction.objects.create(
            user=self.buyer,
            purchase_order=order,
            transaction_code=order.order_code,
            amount=order.total_amount,
            payment_method=Transaction.PaymentMethod.CASH,
            status=Transaction.TransactionStatus.PENDING,
        )
        return order

    def test_delivering_checkout_order_creates_and_auto_assigns_matching_shipper(self):
        order = self._create_processing_checkout_order("99 Nguyễn Thị Thập, Quận 7, TP.HCM")
        self.assertTrue(update_order_status(order.pk, PurchaseOrder.OrderStatus.DELIVERING))

        shipment = ShipPlants.objects.get(purchase_order=order)
        self.assertEqual(shipment.status, ShipPlants.ShipStatus.ASSIGNED)
        self.assertEqual(shipment.staff_id, self.shipper_q7.id)
        self.assertIsNotNone(shipment.assigned_at)

    def test_admin_batch_auto_assign_and_shipper_pod_flow(self):
        pending_ship = ShipPlants.objects.create(
            ship_type=ShipPlants.ShipType.DELIVERY,
            status=ShipPlants.ShipStatus.PENDING,
            delivery_address="15 Lê Thánh Tôn, Quận 1, TP.HCM",
            recipient_name="Công ty ABC",
            recipient_phone="0909333444",
        )

        self.client.force_authenticate(self.admin)
        resp = self.client.post(
            reverse("api_v1:orders:admin-shipment-auto-assign"),
            {"shipment_ids": [str(pending_ship.id)]},
            format="json",
        )
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data["assigned_count"], 1)

        pending_ship.refresh_from_db()
        self.assertEqual(pending_ship.staff_id, self.shipper_q1.id)
        self.assertEqual(pending_ship.status, ShipPlants.ShipStatus.ASSIGNED)

        # Wrong shipper cannot start delivery
        self.client.force_authenticate(self.shipper_q7_user)
        self.assertEqual(
            self.client.post(reverse("api_v1:orders:shipment-start", args=[pending_ship.id])).status_code,
            403,
        )

        # Assigned shipper must take the shipment before starting it
        self.client.force_authenticate(self.shipper_q1_user)
        not_taken = self.client.post(reverse("api_v1:orders:shipment-start", args=[pending_ship.id]))
        self.assertEqual(not_taken.status_code, 409)
        self.client.force_authenticate(self.shipper_q7_user)
        self.assertEqual(
            self.client.post(reverse("api_v1:orders:shipment-accept", args=[pending_ship.id])).status_code, 403
        )
        self.client.force_authenticate(self.shipper_q1_user)
        accept_resp = self.client.post(reverse("api_v1:orders:shipment-accept", args=[pending_ship.id]))
        self.assertEqual(accept_resp.status_code, 200, accept_resp.data)
        self.assertTrue(accept_resp.data["data"]["is_accepted"])
        ShipPlants.objects.filter(pk=pending_ship.pk).update(scheduled_date=timezone.now() + timedelta(days=2))
        too_early = self.client.post(reverse("api_v1:orders:shipment-start", args=[pending_ship.id]))
        self.assertEqual(too_early.status_code, 409)
        ShipPlants.objects.filter(pk=pending_ship.pk).update(scheduled_date=timezone.now())

        # Assigned shipper starts and submits POD
        start_resp = self.client.post(reverse("api_v1:orders:shipment-start", args=[pending_ship.id]))
        self.assertEqual(start_resp.status_code, 200)
        self.assertEqual(start_resp.data["data"]["status"], ShipPlants.ShipStatus.SHIPPING)

        pod_resp = self.client.post(
            reverse("api_v1:orders:shipment-submit-pod", args=[pending_ship.id]),
            {
                "proof_image": "https://example.com/pod.jpg",
                "cod_collected": "0",
                "shipper_notes": "Đã bàn giao tại sảnh",
            },
            format="json",
        )
        self.assertEqual(pod_resp.status_code, 200)
        self.assertEqual(pod_resp.data["data"]["status"], ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM)

    def test_shipper_list_only_returns_delivery_role_users(self):
        care_user = User.objects.create_user(
            email="care-only@plantify.vn",
            password="Password123!",
            full_name="NV Chăm Sóc",
            phone="0902000099",
            role=UserRole.DELIVERY,
            is_staff=True,
        )
        Staff.objects.create(user=care_user, staff_code="NV-CARE-99", is_available=True)
        Staff.objects.create(user=self.admin, staff_code="NV-ADM-99", is_available=True)

        self.client.force_authenticate(self.admin)
        resp = self.client.get(reverse("api_v1:orders:admin-shipper-list"))
        self.assertEqual(resp.status_code, 200)
        returned_emails = {item["email"] for item in resp.data["data"]}
        self.assertEqual(
            returned_emails,
            {"shipper-q1@plantify.vn", "shipper-q7@plantify.vn"},
        )

    def test_closing_an_order_records_the_delivery_milestone(self):
        for new_status, kind in (("COMPLETED", "DELIVERED"), ("CANCELLED", "CANCELLED")):
            with self.subTest(new_status):
                order = self._create_processing_checkout_order("12 Lê Lợi, Quận 1, TP. Hồ Chí Minh")
                self.assertTrue(update_order_status(order.pk, PurchaseOrder.OrderStatus.DELIVERING))
                self.assertTrue(update_order_status(order.pk, new_status))
                shipment = ShipPlants.objects.get(purchase_order=order)
                self.assertEqual(shipment.status, kind)
                self.assertEqual(shipment.events.filter(kind=kind).count(), 1)
                self.assertEqual(shipment.confirmed_date is not None, kind == "DELIVERED")
