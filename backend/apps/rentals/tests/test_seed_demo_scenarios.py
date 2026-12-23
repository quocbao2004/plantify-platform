from io import StringIO

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase
from django.utils import timezone

from apps.rentals.models import MaintenanceTask, RentalOrder

S = RentalOrder.RentalStatus


class SeedDemoScenariosTests(TestCase):
    def test_creates_one_order_per_stage_through_the_real_flow(self):
        call_command("seed_demo_scenarios", stdout=StringIO())

        orders = RentalOrder.objects.filter(notes__startswith="[Demo kịch bản]")
        statuses = sorted(orders.values_list("status", flat=True))
        self.assertEqual(
            statuses,
            sorted([S.PENDING, S.PENDING, S.APPROVED, S.CONTRACT_SIGNED, S.PAID, S.PREPARED, S.HANDOVER,
                    S.ACTIVE, S.ACTIVE, S.ACTIVE]),
        )
        # Đơn đã giao có cây thật gắn vào; đơn bắt đầu thuê từ trước được tạo đúng ngày quá khứ.
        for order in orders.filter(status__in=[S.PREPARED, S.HANDOVER, S.ACTIVE]):
            self.assertTrue(order.assets.exists(), order.order_code)
        today = timezone.localdate()
        self.assertTrue(orders.filter(status=S.ACTIVE, created_at__date__lt=today).exists())
        self.assertLess(abs(timezone.now() - timezone.localtime()).total_seconds(), 1)

        care = MaintenanceTask.objects.filter(rental_contract__rental_order__in=orders)
        self.assertTrue(care.filter(scheduled_date__date=today, staff__user__email="giaohang.demo@plantify.test").exists())
        self.assertTrue(
            care.filter(status=MaintenanceTask.TaskStatus.COMPLETED, customer_status=MaintenanceTask.CustomerStatus.PENDING).exists()
        )

    def test_refuses_to_run_twice_without_force(self):
        call_command("seed_demo_scenarios", stdout=StringIO())
        with self.assertRaises(CommandError):
            call_command("seed_demo_scenarios", stdout=StringIO())
