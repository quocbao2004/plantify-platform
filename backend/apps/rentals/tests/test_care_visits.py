from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.constants.choices import UserRole
from apps.accounts.models import Staff
from apps.catalog.models import PlantAsset
from apps.rentals.models import MaintenanceTask, MaintenanceTaskItem, RentalContract
from apps.rentals.services.care_visits import scanned_code
from apps.rentals.tests.base import User
from apps.rentals.tests.test_handover import DeliveryTestCase

TaskStatus = MaintenanceTask.TaskStatus
Health = MaintenanceTask.HealthStatus
Condition = PlantAsset.HealthCondition


class CareVisitTestCase(DeliveryTestCase):
    """An active rental with two plants at the customer's place and its first care visit assigned."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        carer = User.objects.create_user(
            email="chamsoc@plantify.vn", password="Password123!", full_name="NV Chăm Sóc",
            role=UserRole.WARRANTY, is_staff=True,
        )
        cls.carer = Staff.objects.create(user=carer, staff_code="NV-CS", service_areas=["Quận 3"])

    def setUp(self):
        super().setUp()
        self.hand_over()
        self.client.post(self.url("rental-order-handover-confirm", self.order.pk))
        self.contract = RentalContract.objects.get(rental_order=self.order)
        self.task = self.contract.maintenance_tasks.order_by("scheduled_date").first()
        # Lượt định kỳ chỉ làm được từ ngày hẹn, nên đưa lượt đầu về hôm nay.
        MaintenanceTask.objects.filter(pk=self.task.pk).update(staff=self.carer, scheduled_date=timezone.now())
        self.carer_client = APIClient()
        self.carer_client.force_authenticate(self.carer.user)

    def check(self, plant, health=Health.GOOD, photo=None, code=None, client=None, task=None):
        return (client or self.carer_client).post(
            self.url("maintenance-task-check-plant", (task or self.task).pk),
            {
                "code": code if code is not None else plant.asset_code,
                "health_status": health,
                "photo": photo if photo is not None else f"https://img.example/care-{plant.asset_code}.jpg",
                "notes": "Đã tưới, lau lá",
            },
            format="json",
        )

    def complete(self, task=None):
        return self.carer_client.post(
            self.url("maintenance-task-complete", (task or self.task).pk), {"notes": "Xong"}, format="json"
        )


class CheckPlantTests(CareVisitTestCase):
    def test_staff_sees_the_plants_to_look_after(self):
        listed = self.carer_client.get(self.url("staff-my-tasks")).data["maintenance_tasks"]
        task = next(t for t in listed if t["id"] == str(self.task.pk))
        self.assertEqual({p["asset_code"] for p in task["plants"]}, {"KT-0", "KT-1"})
        self.assertEqual(task["items"], [])

    def test_scanning_a_plant_records_it_and_starts_the_visit(self):
        response = self.check(self.plants[0], Health.NEEDS_CARE)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["data"]["status"], TaskStatus.IN_PROGRESS)
        self.assertEqual(response.data["data"]["items"][0]["asset_code"], "KT-0")

        plant = PlantAsset.objects.get(pk=self.plants[0].pk)
        self.assertEqual(plant.health_condition, Condition.NEEDS_CARE)
        self.assertIsNotNone(plant.last_inspected_at)

    def test_the_qr_link_and_any_letter_case_are_accepted(self):
        self.assertEqual(scanned_code("https://plantify.vn/qr/KT-0?src=print"), "KT-0")
        response = self.check(self.plants[0], code="http://localhost:5173/qr/kt-0/")
        self.assertEqual(response.status_code, 200, response.data)

    def test_scanning_again_overwrites_the_earlier_result(self):
        self.check(self.plants[0], Health.NEEDS_CARE)
        self.check(self.plants[0], Health.GOOD)
        item = MaintenanceTaskItem.objects.get()
        self.assertEqual(item.health_status, Health.GOOD)
        # Cây vừa hồi phục về "Bình thường".
        self.assertEqual(PlantAsset.objects.get(pk=self.plants[0].pk).health_condition, Condition.FAIR)

    def test_a_plant_from_another_contract_is_refused(self):
        stranger = PlantAsset.objects.create(plant_detail=self.zz, asset_code="KT-LA")
        response = self.check(stranger)
        self.assertEqual(response.status_code, 400)
        self.assertIn("KT-LA", str(response.data))
        self.assertFalse(MaintenanceTaskItem.objects.exists())

    def test_every_plant_needs_a_photo(self):
        response = self.check(self.plants[0], photo="  ")
        self.assertEqual(response.status_code, 400)
        self.assertIn("KT-0", str(response.data))

    def test_only_the_assigned_staff_records_plants(self):
        self.assertEqual(self.check(self.plants[0], client=self.staff_client).status_code, 403)

    def test_a_closed_visit_takes_no_more_results(self):
        MaintenanceTask.objects.filter(pk=self.task.pk).update(status=TaskStatus.CANCELLED)
        self.assertEqual(self.check(self.plants[0]).status_code, 409)


class CompleteVisitTests(CareVisitTestCase):
    def test_a_periodic_visit_needs_every_plant(self):
        self.check(self.plants[0])
        response = self.complete()
        self.assertEqual(response.status_code, 400)
        self.assertIn("KT-1", str(response.data))
        self.task.refresh_from_db()
        self.assertEqual(self.task.status, TaskStatus.IN_PROGRESS)

    def test_healthy_plants_complete_the_visit_without_extra_visit(self):
        before = self.contract.maintenance_tasks.count()
        for plant in self.plants:
            self.check(plant)
        response = self.complete()
        self.assertEqual(response.status_code, 200, response.data)
        data = response.data["data"]
        self.assertEqual(data["status"], TaskStatus.COMPLETED)
        self.assertEqual(data["health_status"], Health.GOOD)
        self.assertEqual(data["notes"], "Xong")
        self.assertEqual(self.contract.maintenance_tasks.count(), before)

    def test_the_visit_takes_the_worst_plant(self):
        self.check(self.plants[0], Health.NEEDS_CARE)
        self.check(self.plants[1], Health.DAMAGED)
        self.assertEqual(self.complete().data["data"]["health_status"], Health.DAMAGED)

    def test_a_plant_needing_care_gets_an_extra_visit(self):
        self.contract.maintenance_tasks.exclude(pk=self.task.pk).delete()
        self.check(self.plants[0], Health.NEEDS_CARE)
        self.check(self.plants[1])
        self.assertEqual(self.complete().status_code, 200)

        follow_up = self.contract.maintenance_tasks.get(task_type=MaintenanceTask.TaskType.FOLLOW_UP_CARE)
        self.assertEqual(follow_up.status, TaskStatus.SCHEDULED)
        self.assertIn("KT-0", follow_up.notes)
        self.assertGreater(follow_up.scheduled_date, timezone.now() + timedelta(days=2))

    def test_no_extra_visit_when_the_next_one_is_coming_sooner(self):
        self.contract.maintenance_tasks.exclude(pk=self.task.pk).delete()
        MaintenanceTask.objects.create(
            rental_contract=self.contract, title="Lượt kế", scheduled_date=timezone.now() + timedelta(days=1)
        )
        self.check(self.plants[0], Health.NEEDS_CARE)
        self.check(self.plants[1])
        self.complete()
        self.assertFalse(
            self.contract.maintenance_tasks.filter(task_type=MaintenanceTask.TaskType.FOLLOW_UP_CARE).exists()
        )

    def test_a_follow_up_visit_only_needs_the_plants_it_looked_at(self):
        follow_up = MaintenanceTask.objects.create(
            rental_contract=self.contract,
            staff=self.carer,
            task_type=MaintenanceTask.TaskType.FOLLOW_UP_CARE,
            title="Chăm bổ sung",
            scheduled_date=timezone.now(),
        )
        self.assertEqual(self.complete(follow_up).status_code, 400)
        self.check(self.plants[0], task=follow_up)
        self.assertEqual(self.complete(follow_up).status_code, 200)
