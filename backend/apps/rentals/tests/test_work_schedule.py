from datetime import datetime, time, timedelta

from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.accounts.models import Staff
from apps.rentals.models import MaintenanceTask, ShipPlants
from apps.rentals.services.work_schedule import week_start
from apps.rentals.tests.test_care_visits import CareVisitTestCase


def at(day, hour=9, minute=0):
    return timezone.make_aware(datetime.combine(day, time(hour, minute)))


class WorkScheduleTests(CareVisitTestCase):
    """Tuần sau có một chuyến giao và một lượt chăm sóc của hai nhân viên khác nhau."""

    def setUp(self):
        super().setUp()
        self.monday = week_start(timezone.localdate()) + timedelta(days=7)
        self.contract.maintenance_tasks.exclude(pk=self.task.pk).delete()
        MaintenanceTask.objects.filter(pk=self.task.pk).update(scheduled_date=at(self.monday))
        ShipPlants.objects.filter(pk=self.shipment.pk).update(
            scheduled_date=at(self.monday + timedelta(days=2), 13, 30), status=ShipPlants.ShipStatus.ASSIGNED,
        )

    def team(self, day=None):
        response = self.admin_client.get(self.url("admin-work-schedule"), {"date": day or self.monday})
        self.assertEqual(response.status_code, 200, response.data)
        return response.data["data"]

    def test_staff_only_see_their_own_week(self):
        mine = self.carer_client.get(self.url("staff-my-schedule"), {"date": self.monday}).data["data"]
        self.assertEqual([item["code"] for item in mine["items"]], [self.task.task_code])
        self.assertNotIn("staff", mine)
        self.assertEqual(mine["items"][0]["customer"], self.shipment.recipient_name)

        theirs = self.staff_client.get(self.url("staff-my-schedule"), {"date": self.monday}).data["data"]
        self.assertEqual([item["code"] for item in theirs["items"]], [self.shipment.ship_code])

    def test_admin_sees_everyone_in_order_of_day_and_time(self):
        data = self.team(self.monday + timedelta(days=4))
        self.assertEqual((data["start"], data["end"]), (self.monday, self.monday + timedelta(days=6)))
        self.assertEqual(len(data["days"]), 7)
        self.assertEqual(
            [(item["staff"], item["date"], item["time"]) for item in data["items"]],
            [
                (self.carer.pk, self.monday, "09:00"),
                (self.shipper.pk, self.monday + timedelta(days=2), "13:30"),
            ],
        )
        # Người rảnh cả tuần vẫn có dòng riêng để quản lý biết ai còn trống.
        self.assertEqual(
            {row["id"] for row in data["staff"]}, {self.carer.pk, self.shipper.pk, self.other_shipper.pk}
        )

    def test_week_covers_monday_to_sunday_in_vietnam_time(self):
        for moment, listed in (
            (at(self.monday, 0, 0), True),
            (at(self.monday + timedelta(days=6), 23, 59), True),
            (at(self.monday - timedelta(days=1), 23, 59), False),
            (at(self.monday + timedelta(days=7), 0, 0), False),
        ):
            MaintenanceTask.objects.filter(pk=self.task.pk).update(scheduled_date=moment)
            codes = [item["code"] for item in self.team()["items"]]
            self.assertEqual(self.task.task_code in codes, listed, moment)

    def test_unassigned_jobs_are_listed_and_cancelled_ones_are_not(self):
        MaintenanceTask.objects.filter(pk=self.task.pk).update(staff=None)
        ShipPlants.objects.filter(pk=self.shipment.pk).update(status=ShipPlants.ShipStatus.CANCELLED)
        self.assertEqual([(i["code"], i["staff"]) for i in self.team()["items"]], [(self.task.task_code, None)])

    def test_a_locked_account_keeps_its_row_while_it_still_has_jobs(self):
        self.carer.user.is_active = False
        self.carer.user.save(update_fields=["is_active"])
        row = next(r for r in self.team()["staff"] if r["id"] == self.carer.pk)
        self.assertFalse(row["is_available"])

        MaintenanceTask.objects.filter(pk=self.task.pk).update(staff=self.shipper)
        self.assertNotIn(self.carer.pk, {r["id"] for r in self.team()["staff"]})

    def test_only_unfinished_jobs_of_past_days_are_overdue(self):
        past = self.monday - timedelta(days=14)
        MaintenanceTask.objects.filter(pk=self.task.pk).update(scheduled_date=at(past))
        ShipPlants.objects.filter(pk=self.shipment.pk).update(
            scheduled_date=at(past), status=ShipPlants.ShipStatus.DELIVERED
        )
        overdue = {item["code"]: item["overdue"] for item in self.team(past)["items"]}
        self.assertEqual(overdue, {self.task.task_code: True, self.shipment.ship_code: False})

    def test_this_week_is_the_default_and_bad_dates_are_refused(self):
        today = timezone.localdate()
        data = self.admin_client.get(self.url("admin-work-schedule")).data["data"]
        self.assertEqual((data["start"], data["today"]), (week_start(today), today))
        for bad in ("abc", "2026-02-30", "9999-12-31"):
            self.assertEqual(self.admin_client.get(self.url("admin-work-schedule"), {"date": bad}).status_code, 400)

    def test_the_team_schedule_is_for_admins_only(self):
        self.assertEqual(self.carer_client.get(self.url("admin-work-schedule")).status_code, 403)
        self.assertEqual(self.client.get(self.url("staff-my-schedule")).status_code, 403)

    def test_more_jobs_do_not_cost_more_queries(self):
        def count():
            with CaptureQueriesContext(connection) as queries:
                self.team()
            return len(queries)

        before = count()
        for index in range(3):
            MaintenanceTask.objects.create(
                rental_contract=self.contract, staff=Staff.objects.order_by("created_at")[index % 2],
                title=f"Lượt {index}", scheduled_date=at(self.monday, 10 + index),
            )
        self.assertEqual(count(), before)
