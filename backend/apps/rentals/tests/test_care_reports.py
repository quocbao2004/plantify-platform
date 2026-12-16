from datetime import timedelta

from django.utils import timezone

from apps.rentals.models import MaintenanceTask, RentalContract
from apps.rentals.services.care_reports import auto_confirm_care_reports
from apps.rentals.services.care_scheduler import run_daily_rental_schedule_cycle
from apps.rentals.tests.test_care_visits import CareVisitTestCase

CustomerStatus = MaintenanceTask.CustomerStatus
TaskType = MaintenanceTask.TaskType


class CareReportTestCase(CareVisitTestCase):
    """The first visit is done and its report waits for the customer."""

    def setUp(self):
        super().setUp()
        for plant in self.plants:
            self.check(plant)
        self.complete()
        self.task.refresh_from_db()

    def care(self, client=None):
        return (client or self.client).get(self.url("rental-contract-care", self.contract.pk))

    def report(self):
        return next(t for t in self.care().data["data"] if t["id"] == str(self.task.pk))


class CustomerSeesCareTests(CareReportTestCase):
    def test_completed_visit_waits_for_the_customer(self):
        report = self.report()
        self.assertEqual(report["customer_status"], CustomerStatus.PENDING)
        self.assertEqual({item["asset_code"] for item in report["items"]}, {"KT-0", "KT-1"})
        self.assertIsNotNone(report["confirm_deadline"])

    def test_upcoming_visits_are_listed_too(self):
        statuses = {t["status"] for t in self.care().data["data"]}
        self.assertIn(MaintenanceTask.TaskStatus.SCHEDULED, statuses)

    def test_only_the_renting_customer_sees_the_care(self):
        stranger = self.as_admin()
        stranger.force_authenticate(self.other)
        self.assertEqual(self.care(stranger).status_code, 403)


class ConfirmReportTests(CareReportTestCase):
    def test_customer_confirms(self):
        response = self.client.post(self.url("maintenance-task-confirm", self.task.pk))
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["data"]["customer_status"], CustomerStatus.CONFIRMED)
        self.assertIsNone(response.data["data"]["confirm_deadline"])
        self.assertEqual(self.client.post(self.url("maintenance-task-confirm", self.task.pk)).status_code, 409)

    def test_customer_disputes_and_staff_come_back(self):
        response = self.client.post(
            self.url("maintenance-task-dispute", self.task.pk), {"feedback": "Lá KT-1 vẫn bụi"}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["data"]["customer_status"], CustomerStatus.DISPUTED)
        issue = self.contract.maintenance_tasks.get(task_type=TaskType.ISSUE_CHECK)
        self.assertIn("Lá KT-1 vẫn bụi", issue.notes)

    def test_a_dispute_needs_a_reason(self):
        response = self.client.post(self.url("maintenance-task-dispute", self.task.pk), {"feedback": " "}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_another_customer_cannot_answer(self):
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.post(self.url("maintenance-task-confirm", self.task.pk)).status_code, 403)

    def test_unanswered_reports_confirm_themselves_after_48_hours(self):
        self.assertEqual(auto_confirm_care_reports(), 0)
        MaintenanceTask.objects.filter(pk=self.task.pk).update(completed_date=timezone.now() - timedelta(hours=49))
        self.assertEqual(self.report()["customer_status"], CustomerStatus.AUTO_CONFIRMED)

    def test_the_daily_cycle_confirms_them_too(self):
        MaintenanceTask.objects.filter(pk=self.task.pk).update(completed_date=timezone.now() - timedelta(hours=49))
        self.assertEqual(run_daily_rental_schedule_cycle()["reports_auto_confirmed"], 1)


class ReportWeakPlantTests(CareReportTestCase):
    def test_customer_reports_a_weak_plant(self):
        response = self.client.post(
            self.url("rental-contract-report-issue", self.contract.pk), {"description": "Cây KT-0 vàng lá"}, format="json"
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["data"]["task_type"], TaskType.ISSUE_CHECK)

    def report_weak(self, text):
        return self.client.post(self.url("rental-contract-report-issue", self.contract.pk), {"description": text}, format="json")

    def test_reports_before_the_visit_join_one_issue_check(self):
        self.client.post(self.url("maintenance-task-dispute", self.task.pk), {"feedback": "Lá KT-1 vẫn bụi"}, format="json")
        response = self.report_weak("Cây KT-0 vàng lá")
        self.assertEqual(response.status_code, 201, response.data)
        checks = self.contract.maintenance_tasks.filter(task_type=TaskType.ISSUE_CHECK)
        self.assertEqual(checks.count(), 1)
        self.assertIn("Lá KT-1 vẫn bụi", checks.get().notes)
        self.assertIn("Cây KT-0 vàng lá", checks.get().notes)

    def test_a_report_after_the_check_started_gets_its_own_visit(self):
        self.report_weak("Cây KT-0 vàng lá")
        self.contract.maintenance_tasks.filter(task_type=TaskType.ISSUE_CHECK).update(
            status=MaintenanceTask.TaskStatus.IN_PROGRESS
        )
        self.report_weak("Cây KT-1 rụng lá")
        self.assertEqual(self.contract.maintenance_tasks.filter(task_type=TaskType.ISSUE_CHECK).count(), 2)

    def test_no_report_once_the_contract_has_ended(self):
        RentalContract.objects.filter(pk=self.contract.pk).update(status=RentalContract.ContractStatus.COMPLETED)
        response = self.client.post(
            self.url("rental-contract-report-issue", self.contract.pk), {"description": "Cây KT-0 vàng lá"}, format="json"
        )
        self.assertEqual(response.status_code, 409)
