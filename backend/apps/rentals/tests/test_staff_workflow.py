from datetime import timedelta

from django.utils import timezone

from apps.rentals.models import MaintenanceTask, ShipPlants
from apps.rentals.tests.test_care_visits import CareVisitTestCase
from apps.rentals.tests.test_handover import DeliveryTestCase

ShipStatus = ShipPlants.ShipStatus
Health = MaintenanceTask.HealthStatus


class DeliveryOrderTests(DeliveryTestCase):
    def test_handover_and_failure_need_the_trip_started(self):
        ShipPlants.objects.filter(pk=self.shipment.pk).update(status=ShipStatus.ASSIGNED)
        self.assertEqual(self.hand_over().status_code, 409)
        failed = self.staff_client.post(
            self.url("ship-plants-failed", self.shipment.pk), {"reason": "CUSTOMER_ABSENT", "note": ""}, format="json"
        )
        self.assertEqual(failed.status_code, 409)

    def test_waiting_for_the_customer_is_not_counted_as_waiting_for_admin(self):
        self.assertEqual(self.hand_over().status_code, 200)
        summary = self.staff_client.get(self.url("staff-my-tasks")).data["summary"]
        self.assertEqual(summary["pending_confirm_shipments"], 0)
        self.assertEqual(summary["waiting_customer_shipments"], 1)

    def test_report_counts_the_handed_over_trip(self):
        self.assertEqual(self.hand_over().status_code, 200)
        report = self.staff_client.get(self.url("staff-my-report"), {"period": "today"}).data["data"]
        self.assertEqual(report["summary"]["deliveries"], 1)
        self.assertEqual([row["code"] for row in report["rows"]], [self.shipment.ship_code])


class CareDayTests(CareVisitTestCase):
    def test_periodic_care_waits_for_its_day_but_issue_checks_do_not(self):
        tomorrow = timezone.now() + timedelta(days=1)
        MaintenanceTask.objects.filter(pk=self.task.pk).update(scheduled_date=tomorrow)
        self.assertEqual(self.check(self.plants[0]).status_code, 409)
        self.assertEqual(
            self.carer_client.post(self.url("maintenance-task-start", self.task.pk)).status_code, 409
        )

        MaintenanceTask.objects.filter(pk=self.task.pk).update(task_type=MaintenanceTask.TaskType.ISSUE_CHECK)
        self.assertEqual(self.check(self.plants[0]).status_code, 200)

    def test_report_counts_visits_and_plants(self):
        self.check(self.plants[0])
        self.check(self.plants[1], Health.NEEDS_CARE)
        self.assertEqual(self.complete().status_code, 200)
        summary = self.carer_client.get(self.url("staff-my-report"), {"period": "7d"}).data["data"]["summary"]
        self.assertEqual(
            (summary["care_visits"], summary["plants_checked"], summary["plants_good"], summary["plants_need_care"]),
            (1, 2, 1, 1),
        )
