from datetime import datetime, time, timedelta

from django.utils import timezone

from apps.accounts.models import Staff
from apps.notifications.models import Notification
from apps.orders.models import PurchaseOrder
from apps.rentals.models import MaintenanceTask, RentalContract, RentalOrder, ShipPlants
from apps.rentals.services.work_schedule import week_start
from apps.rentals.tests.test_care_visits import CareVisitTestCase
from apps.rentals.tests.test_handover import DeliveryTestCase


def at(day, hour=9, minute=0):
    return timezone.make_aware(datetime.combine(day, time(hour, minute)))


class PlanCareTests(CareVisitTestCase):
    def setUp(self):
        super().setUp()
        self.monday = week_start(timezone.localdate()) + timedelta(days=7)
        MaintenanceTask.objects.filter(pk=self.task.pk).update(scheduled_date=at(self.monday))
        RentalContract.objects.filter(pk=self.contract.pk).update(end_date=self.monday + timedelta(days=90))

    def plan(self, client=None, **data):
        response = (client or self.admin_client).patch(self.url("admin-plan-care", self.task.pk), data, format="json")
        self.task.refresh_from_db()
        return response

    def test_staff_and_time_are_saved_together(self):
        tuesday = self.monday + timedelta(days=1)
        with self.captureOnCommitCallbacks(execute=True):
            response = self.plan(staff=str(self.shipper.pk), date=str(tuesday), time="14:30")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual((self.task.staff, self.task.scheduled_date), (self.shipper, at(tuesday, 14, 30)))
        self.assertEqual(self.task.reschedule_count, 1)
        self.assertIsNotNone(self.task.assigned_at)
        self.assertEqual(Notification.objects.filter(user=self.shipper.user, kind="TASK_ASSIGNED").count(), 1)
        self.assertFalse(Notification.objects.filter(kind="TASK_RESCHEDULED").exists())

    def test_the_same_staff_is_told_about_the_new_time(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.plan(time="15:00")
        note = Notification.objects.get(user=self.carer.user, kind="TASK_RESCHEDULED")
        self.assertIn("15:00", note.title)
        # Cùng ngày thì khách vẫn còn lượt dời lịch của mình.
        self.assertEqual(self.task.reschedule_count, 0)

    def test_the_customer_is_told_the_old_and_the_new_time(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.plan(staff=str(self.shipper.pk), time="15:00")
        note = Notification.objects.get(kind="VISIT_RESCHEDULED")
        self.assertEqual(note.user, self.order.user)
        self.assertEqual(
            note.title, f"Lịch chăm sóc cây của {self.order.order_code} đổi sang 15:00 {self.monday:%d/%m/%Y}"
        )
        self.assertIn(f"09:00 {self.monday:%d/%m/%Y}", note.body)
        self.assertEqual(note.link, "/orders?tab=RENTALS")

    def test_the_customer_is_not_told_when_only_the_staff_changes(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.plan(staff=str(self.shipper.pk))
        self.assertFalse(Notification.objects.filter(kind="VISIT_RESCHEDULED").exists())

    def test_saving_without_changes_does_nothing(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.plan(staff=str(self.carer.pk), date=str(self.monday), time="09:00")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.task.reschedule_count, 0)
        self.assertFalse(Notification.objects.filter(kind__in=["TASK_RESCHEDULED", "VISIT_RESCHEDULED"]).exists())

    def test_bad_days_and_hours_change_nothing(self):
        for data in (
            {"date": str(timezone.localdate() - timedelta(days=1))},
            {"date": str(self.monday + timedelta(days=6))},
            {"date": str(self.monday + timedelta(days=98))},
            {"time": "07:59"},
            {"time": "17:31"},
        ):
            response = self.plan(staff=str(self.shipper.pk), **data)
            self.assertEqual(response.status_code, 400, data)
            self.assertEqual((self.task.staff, self.task.scheduled_date), (self.carer, at(self.monday)))

    def test_an_overdue_visit_can_be_given_to_someone_else_as_is(self):
        past = at(timezone.localdate() - timedelta(days=2))
        MaintenanceTask.objects.filter(pk=self.task.pk).update(scheduled_date=past)
        self.assertEqual(self.plan(staff=str(self.shipper.pk)).status_code, 200)
        self.assertEqual((self.task.staff, self.task.scheduled_date), (self.shipper, past))

    def test_staff_who_stopped_taking_jobs_are_refused(self):
        Staff.objects.filter(pk=self.shipper.pk).update(is_available=False)
        self.assertEqual(self.plan(staff=str(self.shipper.pk)).status_code, 400)

    def test_a_started_visit_is_locked(self):
        MaintenanceTask.objects.filter(pk=self.task.pk).update(status=MaintenanceTask.TaskStatus.IN_PROGRESS)
        self.assertEqual(self.plan(time="15:00").status_code, 409)

    def test_only_admins_plan(self):
        self.assertEqual(self.plan(client=self.carer_client, time="15:00").status_code, 403)
        self.assertEqual(self.carer_client.post(self.url("admin-work-schedule-auto-assign")).status_code, 403)

    def test_auto_assign_covers_the_week_but_skips_suspended_care(self):
        MaintenanceTask.objects.filter(pk=self.task.pk).update(staff=None)
        url = f'{self.url("admin-work-schedule-auto-assign")}?date={self.monday}'
        RentalContract.objects.filter(pk=self.contract.pk).update(care_suspended_at=timezone.now())
        self.assertEqual(self.admin_client.post(url).data["assigned_count"], 0)
        RentalContract.objects.filter(pk=self.contract.pk).update(care_suspended_at=None)
        response = self.admin_client.post(url).data
        self.assertEqual((response["processed_count"], response["assigned_count"]), (1, 1))
        self.task.refresh_from_db()
        self.assertIsNotNone(self.task.staff_id)


class PlanShipmentTests(DeliveryTestCase):
    def setUp(self):
        super().setUp()
        self.today = timezone.localdate()
        RentalOrder.objects.filter(pk=self.order.pk).update(start_date=self.today + timedelta(days=5))
        ShipPlants.objects.filter(pk=self.shipment.pk).update(
            status=ShipPlants.ShipStatus.ASSIGNED, accepted_by=self.shipper, accepted_at=timezone.now(),
            scheduled_date=at(self.today + timedelta(days=1), 8),
        )

    def plan(self, **data):
        response = self.admin_client.patch(self.url("admin-plan-shipment", self.shipment.pk), data, format="json")
        self.shipment.refresh_from_db()
        return response

    def test_a_new_staff_member_has_to_accept_again(self):
        self.assertEqual(self.plan(staff=str(self.other_shipper.pk)).status_code, 200)
        self.assertEqual(self.shipment.staff, self.other_shipper)
        self.assertFalse(self.shipment.is_accepted)
        self.assertIsNone(self.shipment.accepted_at)

    def test_an_unassigned_shipment_becomes_assigned(self):
        ShipPlants.objects.filter(pk=self.shipment.pk).update(status=ShipPlants.ShipStatus.PENDING, staff=None)
        self.plan(staff=str(self.shipper.pk))
        self.assertEqual(self.shipment.status, ShipPlants.ShipStatus.ASSIGNED)

    def test_a_rental_delivery_may_not_pass_the_start_date(self):
        self.assertEqual(self.plan(date=str(self.today + timedelta(days=6))).status_code, 400)
        response = self.plan(date=str(self.today + timedelta(days=5)), time="13:30")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(self.shipment.scheduled_date, at(self.today + timedelta(days=5), 13, 30))
        self.assertTrue(self.shipment.is_accepted)

    def test_the_customer_is_told_about_a_moved_delivery(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.plan(date=str(self.today + timedelta(days=3)))
        note = Notification.objects.get(kind="VISIT_RESCHEDULED")
        self.assertEqual(note.user, self.order.user)
        self.assertIn("Lịch giao cây", note.title)
        self.assertIn(f"08:00 {self.today + timedelta(days=3):%d/%m/%Y}", note.title)

    def test_a_refused_day_tells_nobody(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.plan(date=str(self.today + timedelta(days=6)))
        self.assertFalse(Notification.objects.filter(kind__in=["TASK_RESCHEDULED", "VISIT_RESCHEDULED"]).exists())

    def test_a_purchase_is_booked_by_day_only(self):
        purchase = PurchaseOrder.objects.create(user=self.order.user, total_amount=0)
        shipment = ShipPlants.objects.create(
            purchase_order=purchase, ship_type=ShipPlants.ShipType.PURCHASE, staff=self.shipper,
            status=ShipPlants.ShipStatus.ASSIGNED, scheduled_date=at(self.today + timedelta(days=1)),
            delivery_address="1 Lê Lợi, Quận 1", recipient_name="Khách", recipient_phone="0909000000",
        )
        url = self.url("admin-plan-shipment", shipment.pk)
        notes = Notification.objects.filter(kind="VISIT_RESCHEDULED")
        with self.captureOnCommitCallbacks(execute=True):
            self.admin_client.patch(url, {"time": "15:00"}, format="json")
        self.assertFalse(notes.exists())
        with self.captureOnCommitCallbacks(execute=True):
            self.admin_client.patch(url, {"date": str(self.today + timedelta(days=2))}, format="json")
        self.assertTrue(notes.get().title.endswith(f"đổi sang {self.today + timedelta(days=2):%d/%m/%Y}"))
        self.assertEqual(notes.get().link, "/orders")

    def test_a_shipment_on_its_way_is_locked(self):
        ShipPlants.objects.filter(pk=self.shipment.pk).update(status=ShipPlants.ShipStatus.SHIPPING)
        self.assertEqual(self.plan(staff=str(self.other_shipper.pk)).status_code, 409)

    def test_the_schedule_marks_who_covers_the_area(self):
        ShipPlants.objects.filter(pk=self.shipment.pk).update(delivery_address="1 Võ Văn Tần, Quận 3, TP.HCM")
        data = self.admin_client.get(self.url("admin-work-schedule"), {"date": self.today + timedelta(days=1)}).data["data"]
        item = next(i for i in data["items"] if i["id"] == self.shipment.pk)
        self.assertEqual((item["area_staff"], item["editable"]), ([self.shipper.pk], True))
