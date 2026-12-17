from django.urls import reverse

from apps.rentals.models import MaintenanceTask
from apps.rentals.tests.test_returns import Condition, RecallTestCase

URL = reverse("api_v1:accounts:admin-sidebar-counts")


class AdminSidebarCountsTests(RecallTestCase):
    def counts(self):
        response = self.admin_client.get(URL)
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def test_only_for_admins(self):
        self.assertIn(self.client.get(URL).status_code, (401, 403))

    def test_counts_follow_who_has_the_next_step(self):
        MaintenanceTask.objects.filter(rental_contract=self.contract).update(staff=None)
        before = self.counts()
        self.assertGreaterEqual(before["maintenance"], 1)
        self.assertEqual(before["closings"], 0)

        self.assertEqual(self.recall(conditions={"KT-1": Condition.DAMAGED}).status_code, 200)
        waiting_customer = self.counts()
        self.assertEqual(waiting_customer["closings"], 0)  # khách chưa xác nhận biên bản
        self.assertEqual(waiting_customer["damage"], 1)  # cây hư lúc thu hồi chờ đánh giá
        self.assertEqual(waiting_customer["maintenance"], 0)  # lượt chăm sóc còn lại đã hủy

        self.assertEqual(self.confirm().status_code, 200)
        self.assertEqual(self.counts()["closings"], 1)  # tới lượt quản lý lập phiếu
