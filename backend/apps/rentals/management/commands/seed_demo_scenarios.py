"""Dữ liệu cho buổi trình bày: mỗi đơn thuê dừng ở một chặng của quy trình.

Khác ``seed_operations_demo`` (ghi thẳng trạng thái), lệnh này đi qua đúng các API và hàm nghiệp vụ
như người dùng bấm trên web, nên số tiền, hợp đồng, vận đơn, lịch chăm sóc, hóa đơn đều khớp quy tắc thật.
Các đơn đã bắt đầu thuê được tạo bằng cách "lùi đồng hồ" về quá khứ (``demo_clock.travel_to``).

Tài khoản (mật khẩu chung bên dưới, chỉ dùng cho dữ liệu demo):
  quanly.demo@plantify.test     quản lý
  giaohang.demo@plantify.test   nhân viên giao nhận & chăm sóc (Quận 3)
  khach.demo@plantify.test      khách cá nhân
  congty.demo@plantify.test     khách công ty
"""

import calendar
from contextlib import ExitStack
from dataclasses import dataclass
from datetime import datetime, time, timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.constants.choices import UserRole
from apps.accounts.services.staff_sync import sync_staff_profile_for_user
from apps.catalog.models import PlantAsset, PlantsDetail
from apps.common import demo_clock
from apps.rentals.models import MaintenanceTask, RentalOrder, ShipPlants
from apps.rentals.services.contract_signing import document_version, send_signing_code, sign_contract
from apps.rentals.services.first_payment import choose_cod
from apps.rentals.services.handover import confirm_handover, create_handover
from apps.rentals.services.rental_requests import approve_rental_order
from apps.rentals.services.task_assignment import auto_assign_pending_workloads
from apps.rentals.utils.rental_periods import rental_end_date

User = get_user_model()

DEMO_PASSWORD = "Password123!"
SIGNING_CODE = 246810
PHOTO = "/images/home/product-snake.webp"
ADDRESS = "12 Võ Văn Tần, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh"
DISTRICT = "Quận 3"
# Đủ cây trong kho cho mọi kịch bản kể cả các đơn đang chờ duyệt.
ASSETS_PER_VARIANT = 12
SNAKE, ZZ = "KB-SNAKE-M", "KB-ZZ-M"
MARKER = "[Demo kịch bản]"

ACCOUNTS = {
    "admin": ("quanly.demo@plantify.test", "Lê Quản Lý", "0908000001", UserRole.ADMIN),
    "staff": ("giaohang.demo@plantify.test", "Trần Văn Giao", "0908000002", UserRole.DELIVERY),
    "person": ("khach.demo@plantify.test", "Nguyễn Minh Khách", "0908000003", UserRole.CUSTOMER),
    "company": ("congty.demo@plantify.test", "Phạm Thu Hà", "0908000004", UserRole.CUSTOMER),
}



def months_before(day, months: int):
    """Cùng ngày của `months` tháng trước (31/03 lùi một tháng thành 28/02)."""
    if not months:
        return day
    index = day.year * 12 + day.month - 1 - months
    year, month = divmod(index, 12)
    return day.replace(year=year, month=month + 1, day=min(day.day, calendar.monthrange(year, month + 1)[1]))


@dataclass
class Scenario:
    label: str
    stop: str  # chặng dừng lại, theo thứ tự của STOPS
    start_in: int  # ngày bắt đầu thuê so với hôm nay (âm: đã bắt đầu)
    months_ago: int = 0  # lùi thêm số tháng: lượt chăm sóc định kỳ rơi vào ngày tròn tháng
    months: int = 3
    plan: str = "PREPAID"
    items: tuple = ((SNAKE, 1),)
    company: bool = False


STOPS = ("PENDING", "APPROVED", "SIGNED", "PAID", "PREPARED", "HANDOVER", "ACTIVE", "CARE_DONE")

SCENARIOS = (
    Scenario("Chờ duyệt (khách cá nhân)", "PENDING", 5),
    Scenario("Chờ khảo sát & duyệt (công ty, 6 cây)", "PENDING", 7, months=12, items=((SNAKE, 3), (ZZ, 3)), company=True),
    Scenario("Chờ khách ký hợp đồng", "APPROVED", 5, items=((ZZ, 1),)),
    Scenario("Chờ khách thanh toán", "SIGNED", 4, plan="MONTHLY"),
    Scenario("Chờ gán cây & hẹn giao", "PAID", 4, items=((SNAKE, 1), (ZZ, 1))),
    Scenario("Giao cây hôm nay (nhân viên đã nhận)", "PREPARED", 0),
    Scenario("Chờ khách xác nhận bàn giao", "HANDOVER", 0, items=((ZZ, 1),)),
    Scenario("Đang thuê, đến lịch chăm sóc hôm nay", "ACTIVE", 0, months_ago=1, months=6, plan="MONTHLY"),
    Scenario("Đang thuê, phiếu chăm sóc chờ khách xác nhận", "CARE_DONE", -1, months_ago=1, items=((ZZ, 2),)),
    Scenario("Sắp hết hạn (tua +3 ngày để thấy lượt thu hồi)", "ACTIVE", -28, months=1),
)


class Command(BaseCommand):
    help = "Tạo các đơn thuê demo, mỗi đơn dừng ở một chặng (chờ duyệt, chờ ký, ... đang thuê, sắp hết hạn)."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="Vẫn tạo thêm khi tài khoản demo đã có đơn.")

    @transaction.atomic
    def handle(self, *args, **options):
        call_command("seed_demo_data", stdout=self.stdout)
        self.users = {key: self._user(*spec) for key, spec in ACCOUNTS.items()}
        if RentalOrder.objects.filter(notes__startswith=MARKER).exists() and not options["force"]:
            raise CommandError("Đã có đơn demo kịch bản. Chạy lại với --force để tạo thêm.")
        self.variants = {sku: PlantsDetail.objects.get(sku=sku) for sku in (SNAKE, ZZ)}
        for variant in self.variants.values():
            for index in range(1, ASSETS_PER_VARIANT + 1):
                PlantAsset.objects.get_or_create(
                    asset_code=f"DEMO-{variant.sku}-{index:02d}", defaults={"plant_detail": variant}
                )

        today = timezone.localdate()
        with ExitStack() as stack:
            # Email (mã ký, thông báo) giữ trong bộ nhớ thay vì in ra; mã ký cố định để tự ký được.
            stack.enter_context(override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend"))
            stack.enter_context(
                mock.patch("apps.rentals.services.contract_signing.secrets.randbelow", return_value=SIGNING_CODE)
            )
            for scenario in SCENARIOS:
                order = self._run(scenario, today)
                order.refresh_from_db()
                self.stdout.write(f"  {order.order_code}  {order.get_status_display():<28} {scenario.label}")

        self.stdout.write(self.style.SUCCESS(f"Đã tạo {len(SCENARIOS)} đơn demo. Mật khẩu các tài khoản: {DEMO_PASSWORD}"))
        for email, _, _, role in ACCOUNTS.values():
            self.stdout.write(f"  {email} ({role})")

    # --- tài khoản -----------------------------------------------------------------------------
    def _user(self, email, full_name, phone, role):
        user, created = User.objects.get_or_create(
            email=email, defaults={"full_name": full_name, "phone": phone, "role": role}
        )
        if created:
            user.set_password(DEMO_PASSWORD)
            if role == UserRole.ADMIN:
                user.is_staff = True
            user.save()
        staff = sync_staff_profile_for_user(user)
        if staff is not None and role == UserRole.DELIVERY:
            staff.service_areas = [DISTRICT]
            staff.save(update_fields=["service_areas", "updated_at"])
        return user

    def _client(self, key):
        client = APIClient()
        client.force_authenticate(self.users[key])
        return client

    @staticmethod
    def _at(day, hour=9):
        return timezone.make_aware(datetime.combine(day, time(hour, 0)))

    @staticmethod
    def _ok(response, expected=(200, 201)):
        if response.status_code not in expected:
            raise CommandError(f"{response.request['PATH_INFO']} -> {response.status_code}: {response.data}")
        return response.data

    # --- từng chặng ----------------------------------------------------------------------------
    def _run(self, scenario: Scenario, today) -> RentalOrder:
        start = months_before(today, scenario.months_ago) + timedelta(days=scenario.start_in)
        # Gửi yêu cầu trước ngày bắt đầu (đủ thời gian chuẩn bị tối thiểu), rồi đi tiếp từng bước.
        booked = min(today, start - timedelta(days=3))
        reached = STOPS.index(scenario.stop)
        with demo_clock.travel_to(self._at(booked)):
            order = self._submit(scenario, start)
            if reached >= STOPS.index("APPROVED"):
                contract = approve_rental_order(order)
            if reached >= STOPS.index("SIGNED"):
                send_signing_code(contract.pk, document_version(contract))
                sign_contract(contract.pk, f"{SIGNING_CODE:06d}", user_agent="seed_demo_scenarios")
            if reached >= STOPS.index("PAID"):
                choose_cod(order)
            if reached >= STOPS.index("PREPARED"):
                shipment = self._assign(order, start)
        if reached < STOPS.index("PREPARED"):
            return order

        with demo_clock.travel_to(self._at(start, 8)):
            staff = self._client("staff")
            self._ok(staff.post(reverse("api_v1:orders:shipment-accept", args=[shipment.pk])))
            if reached < STOPS.index("HANDOVER"):
                return order
            self._ok(staff.post(reverse("api_v1:orders:shipment-start", args=[shipment.pk]), {}, format="json"))
            shipment.refresh_from_db()
            create_handover(shipment, user=self.users["staff"], photo=PHOTO, notes="Đặt cây ở sảnh.")
            if reached < STOPS.index("ACTIVE"):
                return order
            order.refresh_from_db()
            confirm_handover(order, ip_address=None, user_agent="seed_demo_scenarios")
            auto_assign_pending_workloads(maintenance_horizon_days=40)

        if scenario.stop == "CARE_DONE":
            self._care_visit(order)
        else:
            self._assign_care(order)
        return order

    def _submit(self, scenario: Scenario, start) -> RentalOrder:
        customer = self.users["company" if scenario.company else "person"]
        client = self._client("company" if scenario.company else "person")
        terms = {
            "items": [{"plant_detail": str(self.variants[sku].pk), "quantity": qty} for sku, qty in scenario.items],
            "start_date": str(start),
            "end_date": str(rental_end_date(start, scenario.months)),
            "payment_plan": scenario.plan,
        }
        quote = self._ok(client.post(reverse("api_v1:rentals:rental-quote"), terms, format="json"))
        lessee = (
            {"customer_type": "COMPANY", "lessee_name": "Công ty TNHH Xanh Văn Phòng", "id_number": "0312345678",
             "representative": customer.full_name, "position": "Trưởng phòng hành chính"}
            if scenario.company
            else {"customer_type": "PERSON", "lessee_name": customer.full_name, "id_number": "079123456789"}
        )
        data = self._ok(
            client.post(
                reverse("api_v1:rentals:rental-order-list"),
                {
                    **terms,
                    **lessee,
                    "email": customer.email,
                    "recipient_name": customer.full_name,
                    "recipient_phone": customer.phone,
                    "delivery_address": ADDRESS,
                    "delivery_district": DISTRICT,
                    "notes": f"{MARKER} {scenario.label}",
                    "total_rental_amount": quote["total_rental_amount"],
                    "deposit_amount": quote["deposit_amount"],
                },
                format="json",
            )
        )
        return RentalOrder.objects.get(pk=data["id"])

    def _assign(self, order: RentalOrder, start) -> ShipPlants:
        admin = self._client("admin")
        lines = self._ok(admin.get(reverse("api_v1:rentals:rental-order-assets", args=[order.pk])))["lines"]
        assets = [asset["id"] for line in lines for asset in line["free"][: line["quantity"]]]
        self._ok(
            admin.post(
                reverse("api_v1:rentals:rental-order-assets", args=[order.pk]),
                {"assets": assets, "delivery_date": str(start), "slot": "MORNING"},
                format="json",
            )
        )
        shipment = ShipPlants.objects.get(rental_contract=order.contract, ship_type=ShipPlants.ShipType.DELIVERY)
        # Giao cho nhân viên demo (đăng nhập được khi trình bày), dù lịch tự động đã chọn người khác.
        demo_staff = self.users["staff"].staff_profile
        if shipment.staff_id != demo_staff.pk:
            shipment.staff = demo_staff
            shipment.status = ShipPlants.ShipStatus.ASSIGNED
            shipment.save(update_fields=["staff", "status", "updated_at"])
        return shipment

    def _first_care(self, order: RentalOrder) -> MaintenanceTask | None:
        return (
            MaintenanceTask.objects.filter(
                rental_contract=order.contract, task_type=MaintenanceTask.TaskType.PERIODIC_CARE
            )
            .order_by("scheduled_date")
            .first()
        )

    def _assign_care(self, order: RentalOrder) -> MaintenanceTask | None:
        task = self._first_care(order)
        if task is None:
            # Hợp đồng ngắn hơn một tháng không có lượt chăm sóc định kỳ.
            return None
        # Lịch tự động phân công theo khu vực; nhân viên demo luôn nhận để trình bày được ngay.
        if task.staff_id != self.users["staff"].staff_profile.pk:
            task.staff = self.users["staff"].staff_profile
            task.save(update_fields=["staff", "updated_at"])
        return task

    def _care_visit(self, order: RentalOrder) -> None:
        """Nhân viên chăm sóc đúng ngày hẹn (hôm qua): phiếu đang chờ khách xác nhận trong 48 giờ."""
        task = self._assign_care(order)
        if task is None:
            raise CommandError(f"Hợp đồng của {order.order_code} chưa có lịch chăm sóc.")
        with demo_clock.travel_to(self._at(task.scheduled_date, 10)):
            staff = self._client("staff")
            self._ok(staff.post(reverse("api_v1:rentals:maintenance-task-start", args=[task.pk])))
            for link in order.assets.select_related("asset"):
                self._ok(
                    staff.post(
                        reverse("api_v1:rentals:maintenance-task-check-plant", args=[task.pk]),
                        {"code": link.asset.asset_code, "health_status": "GOOD", "photo": PHOTO,
                         "notes": "Cây khỏe, đã tưới và lau lá."},
                        format="json",
                    )
                )
            self._ok(
                staff.post(
                    reverse("api_v1:rentals:maintenance-task-complete", args=[task.pk]),
                    {"notes": "Đã chăm sóc định kỳ."},
                    format="json",
                )
            )
