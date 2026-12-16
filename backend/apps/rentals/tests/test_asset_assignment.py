from datetime import timedelta

from django.utils import timezone

from apps.accounts.constants.choices import UserRole
from apps.accounts.models import Staff
from apps.catalog.models import PlantAsset
from apps.rentals.models import RentalContract, RentalOrder, ShipPlants
from apps.rentals.tests.base import RentalApiTestCase, User

Health = PlantAsset.HealthCondition
AssetStatus = PlantAsset.AssetStatus


class AssetAssignmentTests(RentalApiTestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        shipper = User.objects.create_user(
            email="shipper@plantify.vn", password="Password123!", full_name="Shipper Một",
            phone="0902000011", role=UserRole.DELIVERY, is_staff=True,
        )
        cls.shipper = Staff.objects.create(
            user=shipper, staff_code="NV-SHIP-1", service_areas=["Quận 3"], is_available=True
        )

    def setUp(self):
        super().setUp()
        self.admin_client = self.as_admin()
        self.healthy = [
            PlantAsset.objects.create(plant_detail=self.zz, asset_code=f"KT-{index}") for index in range(3)
        ]
        self.sick = PlantAsset.objects.create(
            plant_detail=self.zz, asset_code="KT-SICK", health_condition=Health.NEEDS_CARE
        )
        self.other_kind = PlantAsset.objects.create(plant_detail=self.snake, asset_code="LH-1")
        self.order = self.paid_order()

    def paid_order(self):
        order = self.submitted_order()  # 2 cây Kim tiền
        self.admin_client.post(self.url("rental-order-approve", order.pk))
        RentalContract.objects.filter(rental_order=order).update(status=RentalContract.ContractStatus.ACTIVE)
        RentalOrder.objects.filter(pk=order.pk).update(status=RentalOrder.RentalStatus.PAID)
        return RentalOrder.objects.get(pk=order.pk)

    def assign(self, assets, day=None, slot="MORNING"):
        return self.admin_client.post(
            self.url("rental-order-assets", self.order.pk),
            {
                "assets": [str(asset.pk) for asset in assets],
                "delivery_date": str(day or self.order.start_date),
                "slot": slot,
            },
            format="json",
        )

    def test_lists_only_healthy_free_plants_of_the_ordered_kind(self):
        response = self.admin_client.get(self.url("rental-order-assets", self.order.pk))
        self.assertEqual(response.status_code, 200)
        (line,) = response.data["lines"]
        self.assertEqual(line["quantity"], 2)
        self.assertEqual({asset["asset_code"] for asset in line["free"]}, {"KT-0", "KT-1", "KT-2"})

    def test_assigning_reserves_plants_and_books_the_delivery(self):
        # Người giao được chọn sau khi lưu xong.
        with self.captureOnCommitCallbacks(execute=True):
            response = self.assign(self.healthy[:2], slot="AFTERNOON")
        self.assertEqual(response.status_code, 200, response.data)

        self.order.refresh_from_db()
        self.assertEqual(self.order.status, RentalOrder.RentalStatus.PREPARED)
        reserved = PlantAsset.objects.filter(status=AssetStatus.RESERVED)
        self.assertEqual(set(reserved), set(self.healthy[:2]))

        shipment = ShipPlants.objects.get(rental_contract=self.order.contract)
        self.assertEqual(shipment.ship_type, ShipPlants.ShipType.DELIVERY)
        local = timezone.localtime(shipment.scheduled_date)
        self.assertEqual((local.date(), local.hour, local.minute), (self.order.start_date, 13, 30))
        self.assertEqual(shipment.delivery_address, self.order.delivery_address)
        self.assertEqual(shipment.staff, self.shipper)

        delivery = self.client.get(self.url("rental-order-list")).data["data"][0]["delivery"]
        self.assertEqual(delivery["slot"], "AFTERNOON")
        self.assertEqual(delivery["staff_name"], "Shipper Một")

    def test_reserved_plants_are_not_counted_twice(self):
        before = self.quote((self.zz, 1)).data["items"][0]["available_quantity"]
        self.assign(self.healthy[:2])
        after = self.quote((self.zz, 1)).data["items"][0]["available_quantity"]
        # 3 cây khỏe - 2 cây giữ cho đơn: trước và sau khi gán đều còn 1.
        self.assertEqual((before, after), (1, 1))

    def test_swapping_a_plant_returns_the_old_one_to_the_warehouse(self):
        self.assign(self.healthy[:2])
        response = self.assign([self.healthy[0], self.healthy[2]], day=self.order.start_date - timedelta(days=1))
        self.assertEqual(response.status_code, 200, response.data)
        self.healthy[1].refresh_from_db()
        self.assertEqual(self.healthy[1].status, AssetStatus.AVAILABLE)
        self.assertEqual(self.order.assets.count(), 2)
        self.assertEqual(ShipPlants.objects.count(), 1)
        shipment = ShipPlants.objects.get()
        self.assertEqual(timezone.localtime(shipment.scheduled_date).date(), self.order.start_date - timedelta(days=1))

    def test_refuses_wrong_count_kind_or_unhealthy_plants(self):
        self.assertIn("cần chọn đúng 2 cây", str(self.assign(self.healthy[:1]).data))
        self.assertEqual(self.assign([self.healthy[0], self.other_kind]).status_code, 400)
        self.assertEqual(self.assign([self.healthy[0], self.sick]).status_code, 409)
        self.assertFalse(PlantAsset.objects.filter(status=AssetStatus.RESERVED).exists())

    def test_cannot_take_a_plant_reserved_for_someone_else(self):
        self.healthy[0].status = AssetStatus.RESERVED
        self.healthy[0].save()
        self.assertEqual(self.assign(self.healthy[:2]).status_code, 409)

    def test_only_paid_orders_and_valid_dates(self):
        self.assertEqual(self.assign(self.healthy[:2], day=timezone.localdate() - timedelta(days=1)).status_code, 400)
        self.assertEqual(self.assign(self.healthy[:2], day=self.order.start_date + timedelta(days=1)).status_code, 400)
        RentalOrder.objects.filter(pk=self.order.pk).update(status=RentalOrder.RentalStatus.CONTRACT_SIGNED)
        self.assertEqual(self.assign(self.healthy[:2]).status_code, 409)

    def test_plants_are_locked_once_the_delivery_left(self):
        self.assign(self.healthy[:2])
        ShipPlants.objects.update(status=ShipPlants.ShipStatus.SHIPPING)
        self.assertEqual(self.assign([self.healthy[0], self.healthy[2]]).status_code, 409)

    def test_customers_cannot_assign(self):
        response = self.client.post(self.url("rental-order-assets", self.order.pk), {}, format="json")
        self.assertEqual(response.status_code, 403)
