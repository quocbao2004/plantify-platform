from django.utils import timezone

from apps.notifications.models import Notification
from apps.rentals.models import MaintenanceTask, RentalExtension
from apps.rentals.services.invoices import issue_due_invoices
from apps.rentals.tests.base import RentalApiTestCase
from apps.rentals.tests.test_extensions import ExtensionTestCase
from apps.rentals.tests.test_invoices import make_monthly


class RentalEventTests(RentalApiTestCase):
    def test_admins_hear_about_a_new_rental_request(self):
        with self.captureOnCommitCallbacks(execute=True):
            order = self.submitted_order()
        notice = Notification.objects.get(user=self.admin)
        self.assertIn(order.order_code, notice.title)
        self.assertEqual(notice.link, "/admin/rentals")
        self.assertFalse(Notification.objects.filter(user=self.customer).exists())


class ContractEventTests(ExtensionTestCase):
    def test_customer_hears_the_extension_is_approved(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.ask()
        self.assertTrue(Notification.objects.filter(user=self.admin, kind="EXTENSION_NEW").exists())
        with self.captureOnCommitCallbacks(execute=True):
            self.approve(RentalExtension.objects.get())
        notice = Notification.objects.get(user=self.customer, kind="EXTENSION_STATUS")
        self.assertIn("đã được duyệt", notice.title)

    def test_staff_hears_about_a_new_care_visit(self):
        task = self.contract.maintenance_tasks.exclude(pk=self.task.pk).first()
        with self.captureOnCommitCallbacks(execute=True):
            task.staff = self.carer
            task.save()
            # Lưu lại không đổi người làm thì không báo lần nữa.
            MaintenanceTask.objects.get(pk=task.pk).save()
        self.assertEqual(Notification.objects.filter(user=self.carer.user, kind="TASK_ASSIGNED").count(), 1)

    def test_customer_gets_the_monthly_invoice_in_the_web(self):
        invoice = make_monthly(self)[0]
        with self.captureOnCommitCallbacks(execute=True):
            issue_due_invoices(today=invoice.issue_date)
        notice = Notification.objects.get(user=self.customer, kind="INVOICE_ISSUED")
        self.assertIn("kỳ 2", notice.title)
        self.assertEqual(notice.link, "/orders?tab=RENTALS")


class NotificationApiTests(RentalApiTestCase):
    def setUp(self):
        super().setUp()
        self.first = Notification.objects.create(user=self.customer, kind="X", title="Một")
        self.second = Notification.objects.create(user=self.customer, kind="X", title="Hai")
        Notification.objects.create(user=self.other, kind="X", title="Của người khác")

    def test_lists_only_my_notifications_newest_first(self):
        data = self.client.get("/api/v1/notifications/").data
        self.assertEqual(data["unread_count"], 2)
        self.assertEqual([row["title"] for row in data["results"]], ["Hai", "Một"])

    def test_mark_one_and_all_as_read(self):
        self.assertEqual(self.client.post(f"/api/v1/notifications/{self.first.pk}/read/").status_code, 200)
        self.assertEqual(self.client.get("/api/v1/notifications/").data["unread_count"], 1)
        self.client.post("/api/v1/notifications/read-all/")
        self.assertEqual(self.client.get("/api/v1/notifications/").data["unread_count"], 0)
        self.assertTrue(Notification.objects.filter(user=self.other, read_at__isnull=True).exists())

    def test_cannot_read_someone_elses(self):
        theirs = Notification.objects.get(user=self.other)
        self.assertEqual(self.client.post(f"/api/v1/notifications/{theirs.pk}/read/").status_code, 404)
        self.assertIsNone(Notification.objects.get(pk=theirs.pk).read_at)

    def test_needs_login(self):
        self.client.logout()
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get("/api/v1/notifications/").status_code, 401)
