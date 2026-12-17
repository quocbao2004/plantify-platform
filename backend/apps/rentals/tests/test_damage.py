from datetime import timedelta
from decimal import Decimal

from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.catalog.models import PlantAsset
from apps.rentals.models import MaintenanceTask, PlantDamageReport, RentalOrderAsset, ShipPlants
from apps.rentals.services.care_scheduler import run_daily_rental_schedule_cycle
from apps.rentals.services.damage import add_workdays, owed_compensation
from apps.rentals.tests.test_care_visits import CareVisitTestCase

Health = MaintenanceTask.HealthStatus
Status = PlantDamageReport.Status
Compensation = PlantDamageReport.CompensationStatus
AssetStatus = PlantAsset.AssetStatus


class DamageTestCase(CareVisitTestCase):
    """The care staff found KT-1 damaged; a spare Kim tiền waits in the warehouse."""

    def setUp(self):
        super().setUp()
        self.spare = PlantAsset.objects.create(plant_detail=self.zz, asset_code="KT-9")
        self.check(self.plants[0])
        self.check(self.plants[1], Health.DAMAGED)
        self.complete()
        self.report = PlantDamageReport.objects.get()

    def assess(self, **payload):
        body = {"cause": "NATURAL", "severity": "MAJOR", "notes": "Thối rễ"}
        body.update(payload)
        return self.admin_client.post(self.url("damage-report-assess", self.report.pk), body, format="json")

    def replace_with_spare(self, **payload):
        return self.assess(
            replacement_asset=str(self.spare.pk),
            delivery_date=str(add_workdays(timezone.localdate(), 1)),
            **payload,
        )


class OpenReportTests(DamageTestCase):
    def test_a_damaged_plant_opens_a_report_for_the_manager(self):
        self.assertEqual(self.report.asset, self.plants[1])
        self.assertEqual(self.report.status, Status.PENDING_REVIEW)
        self.assertEqual(self.report.source_task, self.task)
        listed = self.admin_client.get(self.url("damage-report-list"), {"status": "PENDING_REVIEW"}).data["data"]
        self.assertEqual([r["asset_code"] for r in listed], ["KT-1"])
        # Giá bán có sẵn để form đánh giá tính trước tiền bồi thường.
        self.assertEqual(Decimal(listed[0]["reference_price"]), Decimal("600000"))

    def test_the_same_plant_is_not_reported_twice_while_open(self):
        visit = MaintenanceTask.objects.create(
            rental_contract=self.contract, staff=self.carer, title="Lượt 2", scheduled_date=timezone.now()
        )
        for plant in self.plants:
            self.check(plant, Health.DAMAGED, task=visit)
        self.complete(visit)
        self.assertEqual(PlantDamageReport.objects.filter(asset=self.plants[1]).count(), 1)
        self.assertEqual(PlantDamageReport.objects.count(), 2)

    def test_candidates_are_free_healthy_plants_of_the_same_kind(self):
        PlantAsset.objects.create(plant_detail=self.snake, asset_code="LH-1")
        PlantAsset.objects.create(
            plant_detail=self.zz, asset_code="KT-8", health_condition=PlantAsset.HealthCondition.NEEDS_CARE
        )
        data = self.admin_client.get(self.url("damage-report-candidates", self.report.pk)).data["data"]
        self.assertEqual([c["asset_code"] for c in data], ["KT-9"])


class AssessTests(DamageTestCase):
    def test_minor_natural_damage_is_handled_on_the_spot(self):
        response = self.assess(severity="MINOR")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["data"]["status"], Status.RESOLVED)
        self.assertEqual(response.data["data"]["compensation_status"], Compensation.NONE)
        self.assertFalse(ShipPlants.objects.filter(ship_type=ShipPlants.ShipType.REPLACEMENT).exists())

    def test_major_damage_needs_a_replacement(self):
        self.assertEqual(self.assess().status_code, 400)

    def test_replacement_is_booked_within_three_working_days(self):
        late = str(add_workdays(timezone.localdate(), 4))
        self.assertEqual(self.assess(replacement_asset=str(self.spare.pk), delivery_date=late).status_code, 400)

        response = self.replace_with_spare()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["data"]["status"], Status.REPLACING)
        self.assertEqual(response.data["data"]["replacement_asset_code"], "KT-9")
        self.assertEqual(PlantAsset.objects.get(pk=self.spare.pk).status, AssetStatus.RESERVED)
        shipment = ShipPlants.objects.get(ship_type=ShipPlants.ShipType.REPLACEMENT)
        self.assertEqual(shipment.rental_contract, self.contract)

    def test_a_plant_of_another_kind_cannot_replace(self):
        other = PlantAsset.objects.create(plant_detail=self.snake, asset_code="LH-1")
        response = self.assess(replacement_asset=str(other.pk), delivery_date=str(timezone.localdate()))
        self.assertEqual(response.status_code, 400)

    def test_customer_fault_bills_by_severity(self):
        response = self.replace_with_spare(cause="CUSTOMER")
        data = response.data["data"]
        # Kim tiền M giá bán 600.000đ, nặng -> 50%.
        self.assertEqual(Decimal(data["compensation_amount"]), Decimal("300000"))
        self.assertEqual(data["compensation_status"], Compensation.PENDING)
        self.assertIsNotNone(data["complaint_deadline"])

    def test_a_report_is_judged_once(self):
        self.assess(severity="MINOR")
        self.assertEqual(self.assess(severity="MINOR").status_code, 409)

    def test_only_admin_judges(self):
        self.assertEqual(
            self.client.post(self.url("damage-report-assess", self.report.pk), {}, format="json").status_code, 403
        )


class ReplacementTests(DamageTestCase):
    def setUp(self):
        super().setUp()
        self.replace_with_spare()
        self.shipment = ShipPlants.objects.get(ship_type=ShipPlants.ShipType.REPLACEMENT)
        ShipPlants.objects.filter(pk=self.shipment.pk).update(staff=self.shipper, status=ShipPlants.ShipStatus.SHIPPING)

    def done(self, photo="https://img.example/kt-9.jpg", client=None):
        return (client or self.staff_client).post(
            self.url("ship-plants-replace", self.shipment.pk), {"photo": photo, "notes": "Đã đặt"}, format="json"
        )

    def test_staff_sees_which_plant_to_swap(self):
        listed = self.staff_client.get(self.url("staff-my-tasks")).data["shipments"]
        swap = next(s for s in listed if s["id"] == str(self.shipment.pk))["replacement"]
        self.assertEqual((swap["old_asset_code"], swap["new_asset_code"]), ("KT-1", "KT-9"))

    def test_swap_moves_the_new_plant_into_the_rental(self):
        response = self.done()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["data"]["status"], Status.RESOLVED)
        codes = set(RentalOrderAsset.objects.filter(rental_order=self.order).values_list("asset__asset_code", flat=True))
        self.assertEqual(codes, {"KT-0", "KT-9"})
        self.assertEqual(PlantAsset.objects.get(pk=self.spare.pk).status, AssetStatus.RENTED)
        old = PlantAsset.objects.get(pk=self.plants[1].pk)
        self.assertEqual((old.status, old.health_condition), (AssetStatus.MAINTENANCE, PlantAsset.HealthCondition.DAMAGED))
        self.shipment.refresh_from_db()
        self.assertEqual(self.shipment.status, ShipPlants.ShipStatus.DELIVERED)

    def test_a_photo_is_required(self):
        self.assertEqual(self.done(photo=" ").status_code, 400)

    def test_plain_proof_of_delivery_is_refused(self):
        response = self.staff_client.post(
            reverse("api_v1:orders:shipment-submit-pod", args=[self.shipment.pk]),
            {"proof_image": "https://img.example/x.jpg"},
            format="json",
        )
        self.assertEqual(response.status_code, 409)
        self.assertEqual(self.done(client=APIClient()).status_code, 401)


class CompensationTests(DamageTestCase):
    def setUp(self):
        super().setUp()
        self.replace_with_spare(cause="CUSTOMER")

    def complain(self, text="Cây bị thối rễ từ trước"):
        return self.client.post(self.url("damage-report-complain", self.report.pk), {"text": text}, format="json")

    def test_customer_sees_the_bill(self):
        data = self.client.get(self.url("rental-contract-damage-reports", self.contract.pk)).data["data"]
        self.assertEqual(data[0]["compensation_status"], Compensation.PENDING)

    def test_customer_complains_and_the_manager_waives(self):
        self.assertEqual(self.complain().status_code, 200)
        response = self.admin_client.post(
            self.url("damage-report-resolve-complaint", self.report.pk),
            {"waive": True, "response": "Đồng ý, lỗi do cây"},
            format="json",
        )
        self.assertEqual(response.data["data"]["compensation_status"], Compensation.WAIVED)
        self.assertEqual(owed_compensation(self.contract), Decimal("0"))

    def test_the_manager_may_keep_the_bill(self):
        self.complain()
        self.admin_client.post(
            self.url("damage-report-resolve-complaint", self.report.pk), {"waive": False}, format="json"
        )
        self.assertEqual(owed_compensation(self.contract), Decimal("300000"))

    def test_no_complaint_after_three_days(self):
        PlantDamageReport.objects.filter(pk=self.report.pk).update(
            complaint_deadline=timezone.now() - timedelta(minutes=1)
        )
        self.assertEqual(self.complain().status_code, 409)

    def test_unchallenged_bills_become_final(self):
        PlantDamageReport.objects.filter(pk=self.report.pk).update(
            complaint_deadline=timezone.now() - timedelta(minutes=1)
        )
        self.assertEqual(run_daily_rental_schedule_cycle()["compensations_settled"], 1)
        self.assertEqual(owed_compensation(self.contract), Decimal("300000"))

    def test_another_customer_cannot_complain(self):
        self.client.force_authenticate(self.other)
        self.assertEqual(self.complain().status_code, 403)
