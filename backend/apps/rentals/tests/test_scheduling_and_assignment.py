from datetime import date, datetime, time, timedelta
from decimal import Decimal
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.constants.choices import UserRole
from apps.accounts.models import Staff
from apps.catalog.constants.choices import CareLevel
from apps.catalog.models import Category, PlantAsset, Plants, PlantsDetail
from apps.rentals.models import (
    MaintenanceTask,
    RentalContract,
    RentalOrder,
    RentalOrderAsset,
    RentalOrderDetail,
    ShipPlants,
)
from apps.rentals.services import (
    extract_district_from_address,
    generate_maintenance_schedule,
    care_visit_dates,
    run_daily_rental_schedule_cycle,
)

User = get_user_model()


class SchedulingAndAssignmentTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(
            email="admin-sched@plantify.vn", password="Password123!", full_name="Admin"
        )
        cls.customer = User.objects.create_user(
            email="customer-sched@plantify.vn", password="Password123!", full_name="Khách A", phone="0901000001"
        )
        cls.other_customer = User.objects.create_user(
            email="customer-b@plantify.vn", password="Password123!", full_name="Khách B", phone="0901000002"
        )

        cls.care_user_q1 = User.objects.create_user(
            email="care-q1@plantify.vn",
            password="Password123!",
            full_name="NV Chăm Q1",
            phone="0901000011",
            role=UserRole.DELIVERY,
            is_staff=True,
        )
        cls.care_staff_q1 = Staff.objects.create(
            user=cls.care_user_q1,
            staff_code="NV-CARE-Q1",
            service_areas=["Quận 1", "Quận 3"],
            max_daily_tasks=2,
            is_available=True,
        )

        cls.care_user_q10 = User.objects.create_user(
            email="care-q10@plantify.vn",
            password="Password123!",
            full_name="NV Chăm Q10",
            phone="0901000012",
            role=UserRole.DELIVERY,
            is_staff=True,
        )
        cls.care_staff_q10 = Staff.objects.create(
            user=cls.care_user_q10,
            staff_code="NV-CARE-Q10",
            service_areas=["Quận 10"],
            max_daily_tasks=5,
            is_available=True,
        )

        cls.delivery_user = User.objects.create_user(
            email="ship-q1@plantify.vn",
            password="Password123!",
            full_name="NV Giao Q1",
            phone="0901000013",
            role=UserRole.DELIVERY,
            is_staff=True,
        )
        cls.delivery_staff = Staff.objects.create(
            user=cls.delivery_user,
            staff_code="NV-DEL-Q1",
            service_areas=["Quận 1"],
            max_daily_tasks=5,
            is_available=True,
        )

        category = Category.objects.create(name="Cây văn phòng")
        cls.easy_plant = Plants.objects.create(
            category=category, name="Lưỡi hổ", care_level=CareLevel.EASY
        )
        cls.hard_plant = Plants.objects.create(
            category=category, name="Dương xỉ", care_level=CareLevel.DIFFICULT
        )
        cls.easy_detail = PlantsDetail.objects.create(
            plant=cls.easy_plant, sku="LH-S", size="S", sale_price=200000, rental_price=80000, stock_quantity=10
        )
        cls.hard_detail = PlantsDetail.objects.create(
            plant=cls.hard_plant, sku="DX-M", size="M", sale_price=400000, rental_price=150000, stock_quantity=10
        )

    def setUp(self):
        self.client = APIClient()

    def _create_active_contract(self, *, code_suffix="001", address="123 Nguyễn Huệ, Quận 1, TP.HCM", start_offset=0, days=35):
        start_d = timezone.localdate() + timedelta(days=start_offset)
        end_d = start_d + timedelta(days=days)
        order = RentalOrder.objects.create(
            user=self.customer,
            order_code=f"RO-{code_suffix}",
            start_date=start_d,
            end_date=end_d,
            total_rental_amount=Decimal("600000.00"),
            deposit_amount=Decimal("300000.00"),
            status=RentalOrder.RentalStatus.ACTIVE,
            delivery_address=address,
            recipient_name="Anh Minh",
            recipient_phone="0909888777",
        )
        RentalOrderDetail.objects.create(
            rental_order=order,
            plant_detail=self.easy_detail,
            quantity=1,
            rental_price=Decimal("80000.00"),
            rental_duration_days=days,
            total_price=Decimal("80000.00"),
        )
        RentalOrderDetail.objects.create(
            rental_order=order,
            plant_detail=self.hard_detail,
            quantity=1,
            rental_price=Decimal("150000.00"),
            rental_duration_days=days,
            total_price=Decimal("150000.00"),
        )
        return RentalContract.objects.create(
            rental_order=order,
            contract_code=f"HD-{code_suffix}",
            start_date=start_d,
            end_date=end_d,
            total_value=Decimal("600000.00"),
            deposit_amount=Decimal("300000.00"),
            status=RentalContract.ContractStatus.ACTIVE,
        )

    def test_extract_district_avoids_partial_number_collision(self):
        self.assertEqual(extract_district_from_address("250 Lý Thường Kiệt, Quận 10, TP.HCM"), "quan 10")
        self.assertEqual(extract_district_from_address("10 Lê Lợi, Quận 1, TP.HCM"), "quan 1")
        self.assertEqual(extract_district_from_address("1 Võ Văn Ngân, Thủ Đức, TP.HCM"), "tp. thu duc")

    def test_care_visits_fall_on_each_monthly_anniversary_of_the_contract(self):
        # Thuê từ 31/01: tháng 2 không có ngày 31 nên lượt đầu vào 01/03 (ngày tròn một tháng), Chủ nhật dời sang thứ Hai.
        visits = care_visit_dates(date(2027, 1, 31), date(2027, 5, 30))
        self.assertEqual(visits[0], date(2027, 3, 1))
        self.assertEqual(len(visits), 3)
        self.assertTrue(all(visit.weekday() != 6 for visit in visits))
        self.assertEqual(care_visit_dates(date(2027, 1, 1), date(2027, 1, 20)), [])

    def test_generate_schedule_books_one_visit_per_month_and_assigns_horizon_with_area_match(self):
        contract = self._create_active_contract(code_suffix="SCHED-1", address="88 Đồng Khởi, Quận 1, TP.HCM", days=95)

        tasks = generate_maintenance_schedule(contract, auto_assign_days=35)
        self.assertEqual(len(tasks), 3)
        self.assertEqual(
            [timezone.localdate(task.scheduled_date) for task in tasks],
            care_visit_dates(contract.start_date, contract.end_date),
        )

        # Lượt đầu nằm trong 35 ngày tới: giao luôn cho nhân viên.
        self.assertIsNotNone(tasks[0].staff_id)
        # Lượt xa hơn chờ tới gần ngày mới giao.
        self.assertIsNone(tasks[-1].staff_id)

        # Chạy lại không tạo trùng.
        self.assertEqual(generate_maintenance_schedule(contract, auto_assign_days=35), [])

    def test_daily_capacity_limit_overflows_to_next_available_staff(self):
        # care_staff_q1 has max_daily_tasks = 2
        target_dt = timezone.now() + timedelta(days=1)
        if target_dt.weekday() == 6:
            target_dt += timedelta(days=1)

        contracts = [
            self._create_active_contract(code_suffix=f"CAP-{i}", address="50 Nguyễn Huệ, Quận 1", days=14)
            for i in range(3)
        ]
        created = []
        for idx, c in enumerate(contracts):
            t = MaintenanceTask.objects.create(
                rental_contract=c,
                title=f"Care {idx}",
                scheduled_date=target_dt,
            )
            created.append(t)

        self.client.force_authenticate(self.admin)
        resp = self.client.post(
            reverse("api_v1:rentals:maintenance-task-auto-assign"),
            {"task_ids": [str(t.id) for t in created]},
            format="json",
        )
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data["assigned_count"], 3)

        q1_count = MaintenanceTask.objects.filter(id__in=[t.id for t in created], staff=self.care_staff_q1).count()
        q10_count = MaintenanceTask.objects.filter(id__in=[t.id for t in created], staff=self.care_staff_q10).count()
        self.assertEqual(q1_count, 2)
        self.assertEqual(q10_count, 1)

    def test_staff_task_execution_permissions_and_reschedule_rule(self):
        contract = self._create_active_contract(code_suffix="PERM-1", address="100 Thành Thái, Quận 10", days=20)
        visit_dt = timezone.make_aware(
            datetime.combine(timezone.localdate() + timedelta(days=2), time(hour=9)),
            timezone.get_current_timezone(),
        )
        if visit_dt.weekday() == 6:
            visit_dt += timedelta(days=1)

        task = MaintenanceTask.objects.create(
            rental_contract=contract,
            staff=self.care_staff_q10,
            title="Chăm sóc định kỳ",
            scheduled_date=visit_dt,
        )

        # Another staff (Q1) cannot view or start Q10's task
        self.client.force_authenticate(self.care_user_q1)
        self.assertEqual(
            self.client.post(reverse("api_v1:rentals:maintenance-task-start", args=[task.id])).status_code,
            403,
        )

        # Customer can reschedule once within ±3 days (non-Sunday)
        self.client.force_authenticate(self.customer)
        new_dt = visit_dt + timedelta(days=1)
        if new_dt.weekday() == 6:
            new_dt += timedelta(days=1)
        resched_resp = self.client.post(
            reverse("api_v1:rentals:maintenance-task-reschedule", args=[task.id]),
            {"scheduled_date": new_dt.isoformat(), "reason": "Khách đi công tác"},
            format="json",
        )
        self.assertEqual(resched_resp.status_code, 200, resched_resp.data)
        self.assertEqual(resched_resp.data["data"]["reschedule_count"], 1)

        # Second reschedule by customer is rejected (BR-26)
        second_resched = self.client.post(
            reverse("api_v1:rentals:maintenance-task-reschedule", args=[task.id]),
            {"scheduled_date": (new_dt + timedelta(days=1)).isoformat()},
            format="json",
        )
        self.assertEqual(second_resched.status_code, 400)

        # Assigned staff (Q10) sees it in my-tasks and can start -> complete
        self.client.force_authenticate(self.care_user_q10)
        my_tasks_resp = self.client.get(reverse("api_v1:rentals:staff-my-tasks"))
        self.assertEqual(my_tasks_resp.status_code, 200)
        self.assertEqual(len(my_tasks_resp.data["maintenance_tasks"]), 1)

        # Periodic care cannot start before its day
        too_early = self.client.post(reverse("api_v1:rentals:maintenance-task-start", args=[task.id]))
        self.assertEqual(too_early.status_code, 409)
        MaintenanceTask.objects.filter(pk=task.pk).update(scheduled_date=timezone.now())

        start_resp = self.client.post(reverse("api_v1:rentals:maintenance-task-start", args=[task.id]))
        self.assertEqual(start_resp.status_code, 200)
        self.assertEqual(start_resp.data["data"]["status"], MaintenanceTask.TaskStatus.IN_PROGRESS)

        order = contract.rental_order
        for detail in order.details.all():
            asset = PlantAsset.objects.create(plant_detail=detail.plant_detail, asset_code=f"PERM-{detail.pk}")
            RentalOrderAsset.objects.create(rental_order=order, detail=detail, asset=asset)
            check_resp = self.client.post(
                reverse("api_v1:rentals:maintenance-task-check-plant", args=[task.id]),
                {
                    "code": asset.asset_code,
                    "health_status": MaintenanceTask.HealthStatus.GOOD,
                    "photo": "https://example.com/care-ok.jpg",
                },
                format="json",
            )
            self.assertEqual(check_resp.status_code, 200, check_resp.data)

        complete_resp = self.client.post(
            reverse("api_v1:rentals:maintenance-task-complete", args=[task.id]),
            {"notes": "Đã tưới và lau lá"},
            format="json",
        )
        self.assertEqual(complete_resp.status_code, 200)
        self.assertEqual(complete_resp.data["data"]["status"], MaintenanceTask.TaskStatus.COMPLETED)

    def test_daily_scheduler_creates_and_assigns_return_for_expired_contract(self):
        expired_contract = self._create_active_contract(
            code_suffix="EXP-1",
            address="45 Lê Lợi, Quận 1, TP.HCM",
            start_offset=-35,
            days=30,
        )
        out = StringIO()
        call_command("run_rental_scheduler", stdout=out)

        return_ship = ShipPlants.objects.filter(
            rental_contract=expired_contract,
            ship_type=ShipPlants.ShipType.RETURN,
        ).first()
        self.assertIsNotNone(return_ship)
        self.assertEqual(return_ship.staff_id, self.delivery_staff.id)
        self.assertEqual(return_ship.status, ShipPlants.ShipStatus.ASSIGNED)
