from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.constants.choices import UserRole
from apps.accounts.models import Staff
from apps.catalog.models import PlantAsset
from apps.rentals.models import MaintenanceTask, RentalContract, RentalHandover, RentalOrder, ShipPlants
from apps.rentals.tests.base import RentalApiTestCase, User

AssetStatus = PlantAsset.AssetStatus
ShipStatus = ShipPlants.ShipStatus


class DeliveryTestCase(RentalApiTestCase):
    """A paid order with two plants picked and a delivery on the way with its assigned staff."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        shipper = User.objects.create_user(
            email="giao@plantify.vn", password="Password123!", full_name="Shipper Một",
            phone="0902000011", role=UserRole.DELIVERY, is_staff=True,
        )
        cls.shipper = Staff.objects.create(user=shipper, staff_code="NV-GIAO", service_areas=["Quận 3"])
        other = User.objects.create_user(
            email="giao2@plantify.vn", password="Password123!", role=UserRole.DELIVERY, is_staff=True
        )
        cls.other_shipper = Staff.objects.create(user=other, staff_code="NV-GIAO-2")

    def setUp(self):
        super().setUp()
        self.admin_client = self.as_admin()
        self.plants = [PlantAsset.objects.create(plant_detail=self.zz, asset_code=f"KT-{i}") for i in range(2)]
        order = self.submitted_order()
        self.admin_client.post(self.url("rental-order-approve", order.pk))
        RentalContract.objects.filter(rental_order=order).update(status=RentalContract.ContractStatus.ACTIVE)
        RentalOrder.objects.filter(pk=order.pk).update(status=RentalOrder.RentalStatus.PAID)
        self.admin_client.post(
            self.url("rental-order-assets", order.pk),
            {"assets": [str(p.pk) for p in self.plants], "delivery_date": str(order.start_date), "slot": "MORNING"},
            format="json",
        )
        self.order = RentalOrder.objects.get(pk=order.pk)
        self.shipment = ShipPlants.objects.get()
        ShipPlants.objects.filter(pk=self.shipment.pk).update(staff=self.shipper, status=ShipStatus.SHIPPING)
        self.staff_client = APIClient()
        self.staff_client.force_authenticate(self.shipper.user)

    def hand_over(self, photos=None, client=None):
        photos = photos if photos is not None else {str(p.pk): f"https://img.example/{p.asset_code}.jpg" for p in self.plants}
        return (client or self.staff_client).post(
            self.url("ship-plants-handover", self.shipment.pk), {"photos": photos, "notes": "Đặt cạnh cửa sổ"}, format="json"
        )

    def listed(self):
        return self.client.get(self.url("rental-order-list")).data["data"][0]


class HandoverTests(DeliveryTestCase):
    def test_staff_records_each_plant_and_customer_sees_the_record(self):
        response = self.hand_over()
        self.assertEqual(response.status_code, 200, response.data)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, RentalOrder.RentalStatus.HANDOVER)
        self.shipment.refresh_from_db()
        self.assertEqual(self.shipment.status, ShipStatus.DELIVERED_PENDING_CONFIRM)

        handover = self.listed()["handover"]
        self.assertEqual(handover["status"], "PENDING")
        self.assertEqual({item["asset_code"] for item in handover["items"]}, {"KT-0", "KT-1"})
        self.assertEqual(handover["staff_name"], "Shipper Một")

    def test_every_plant_needs_a_photo(self):
        photos = {str(self.plants[0].pk): "https://img.example/a.jpg"}
        self.assertIn("KT-1", str(self.hand_over(photos).data))
        self.assertFalse(RentalHandover.objects.exists())

    def test_only_the_assigned_staff_records_the_handover(self):
        stranger = APIClient()
        stranger.force_authenticate(self.other_shipper.user)
        self.assertEqual(self.hand_over(client=stranger).status_code, 403)

    def test_plain_delivery_proof_is_refused_for_rentals(self):
        response = self.staff_client.post(f"/api/v1/orders/shipments/{self.shipment.pk}/submit-pod/", {}, format="json")
        self.assertEqual(response.status_code, 409)
        patched = self.admin_client.patch(
            f"/api/v1/orders/admin/shipments/{self.shipment.pk}/", {"status": "DELIVERED"}, format="json"
        )
        self.assertEqual(patched.status_code, 409)

    def test_customer_confirms_and_the_rental_starts(self):
        self.hand_over()
        response = self.client.post(
            self.url("rental-order-handover-confirm", self.order.pk), HTTP_USER_AGENT="Trình duyệt thử"
        )
        self.assertEqual(response.status_code, 200, response.data)

        self.order.refresh_from_db()
        self.assertEqual(self.order.status, RentalOrder.RentalStatus.ACTIVE)
        self.shipment.refresh_from_db()
        self.assertEqual(self.shipment.status, ShipStatus.DELIVERED)
        for plant in self.plants:
            plant.refresh_from_db()
            self.assertEqual(plant.status, AssetStatus.RENTED)
            self.assertIn("Võ Văn Tần", plant.current_location)
        handover = RentalHandover.objects.get()
        self.assertEqual((handover.status, handover.user_agent), ("CONFIRMED", "Trình duyệt thử"))
        self.assertTrue(MaintenanceTask.objects.filter(rental_contract=self.order.contract).exists())
        self.assertEqual(self.client.post(self.url("rental-order-handover-confirm", self.order.pk)).status_code, 409)

    def test_customer_refuses_and_the_shop_delivers_again(self):
        self.hand_over()
        url = self.url("rental-order-handover-reject", self.order.pk)
        self.assertEqual(self.client.post(url, {"reason": " "}, format="json").status_code, 400)
        response = self.client.post(url, {"reason": "Cây KT-1 gãy cành"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)

        self.order.refresh_from_db()
        self.assertEqual(self.order.status, RentalOrder.RentalStatus.PREPARED)
        self.shipment.refresh_from_db()
        self.assertEqual(self.shipment.status, ShipStatus.CANCELLED)
        self.assertEqual(self.listed()["handover"]["reject_reason"], "Cây KT-1 gãy cành")
        # Cây vẫn giữ cho đơn; kho hẹn giao lại thì tạo vận đơn mới.
        self.assertEqual(set(PlantAsset.objects.values_list("status", flat=True)), {AssetStatus.RESERVED})
        again = self.admin_client.post(
            self.url("rental-order-assets", self.order.pk),
            {"assets": [str(p.pk) for p in self.plants], "delivery_date": str(self.order.start_date), "slot": "AFTERNOON"},
            format="json",
        )
        self.assertEqual(again.status_code, 200, again.data)
        self.assertEqual(ShipPlants.objects.exclude(status=ShipStatus.CANCELLED).count(), 1)

    def test_only_the_renting_customer_responds(self):
        self.hand_over()
        stranger = APIClient()
        stranger.force_authenticate(self.other)
        self.assertEqual(stranger.post(self.url("rental-order-handover-confirm", self.order.pk)).status_code, 404)

    def test_care_starts_from_the_day_the_plants_arrive(self):
        RentalOrder.objects.filter(pk=self.order.pk).update(start_date=timezone.localdate() - timedelta(days=10))
        RentalContract.objects.filter(pk=self.order.contract.pk).update(
            start_date=timezone.localdate() - timedelta(days=10)
        )
        self.hand_over()
        self.client.post(self.url("rental-order-handover-confirm", self.order.pk))
        first = MaintenanceTask.objects.order_by("scheduled_date").first()
        self.assertGreaterEqual(timezone.localdate(first.scheduled_date), timezone.localdate())
