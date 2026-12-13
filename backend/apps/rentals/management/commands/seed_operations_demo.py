from datetime import datetime, time, timedelta
from decimal import Decimal
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.constants.choices import UserRole
from apps.accounts.models import Staff
from apps.accounts.services.staff_sync import sync_staff_profile_for_user
from apps.catalog.constants.choices import CareLevel, LightRequirement
from apps.catalog.models import Category, Plants, PlantsDetail
from apps.orders.models import PurchaseOrder, PurchaseOrderDetail
from apps.payments.models import Transaction
from apps.rentals.models import (
    MaintenanceTask,
    RentalContract,
    RentalOrder,
    RentalOrderDetail,
    ShipPlants,
)
from apps.rentals.services.care_scheduler import generate_maintenance_schedule

User = get_user_model()

DEMO_PASSWORD = "Password123!"


class Command(BaseCommand):
    help = "Tạo dữ liệu mẫu đầy đủ cho điều phối giao nhận, lịch chăm sóc định kỳ và phân công nhân viên."

    @transaction.atomic
    def handle(self, *args, **options):
        now = timezone.now()
        today = timezone.localdate()
        tz = timezone.get_current_timezone()

        # 1. Đảm bảo có đủ khách hàng & nhân viên mẫu cho mọi role + cấu hình khu vực
        customer, _ = User.objects.get_or_create(
            email="checkout.daydu@plantify.test",
            defaults={
                "full_name": "Nguyễn Minh Khách",
                "phone": "0901234567",
                "role": UserRole.CUSTOMER,
            },
        )

        staff_specs = [
            (
                "khanhdaubo@gmail.com",
                "Trần Văn Giao",
                "0908111221",
                UserRole.DELIVERY,
                ["Quận 1", "Quận 3", "Quận Bình Thạnh"],
                8,
            ),
            (
                "shipper.nam@plantify.test",
                "Lê Hoàng Shipper Q7",
                "0908111222",
                UserRole.DELIVERY,
                ["Quận 7", "Quận 4", "Huyện Nhà Bè"],
                8,
            ),
            (
                "shipper.thuduc@plantify.test",
                "Phạm Quốc Thủ Đức",
                "0908111223",
                UserRole.DELIVERY,
                ["TP. Thủ Đức", "Quận Bình Thạnh"],
                8,
            ),
            (
                "khanhchodien@gmail.com",
                "Ngô Bảo Chăm Cây",
                "0908111331",
                UserRole.STAFF,
                ["Quận 1", "Quận 3", "Quận 10"],
                6,
            ),
            (
                "care.thuduc@plantify.test",
                "Võ Thảo Kỹ Thuật",
                "0908111332",
                UserRole.STAFF,
                ["TP. Thủ Đức", "Quận 7"],
                6,
            ),
            (
                "khanhchocho@gmail.com",
                "Đặng Minh Bảo Hành",
                "0908111441",
                UserRole.WARRANTY,
                ["Quận 1", "Quận 3", "Quận 4"],
                6,
            ),
        ]

        staff_by_email: dict[str, Staff] = {}
        for email, full_name, phone, role, areas, max_tasks in staff_specs:
            user, created = User.objects.get_or_create(
                email=email,
                defaults={
                    "full_name": full_name,
                    "phone": phone,
                    "role": role,
                    "is_staff": True,
                    "is_active": True,
                },
            )
            if created:
                user.set_password(DEMO_PASSWORD)
                user.save(update_fields=["password"])
            staff = sync_staff_profile_for_user(user)
            if staff:
                if not staff.service_areas:
                    staff.service_areas = areas
                staff.max_daily_tasks = max_tasks
                staff.is_available = True
                staff.save(update_fields=["service_areas", "max_daily_tasks", "is_available", "updated_at"])
                staff_by_email[email] = staff

        # 2. Đảm bảo có đủ cây cho 3 mức CareLevel (EASY / MODERATE / DIFFICULT)
        category, _ = Category.objects.get_or_create(
            slug="cay-trong-nha",
            defaults={"name": "Cây trong nhà", "description": "Cây nội thất cho văn phòng & nhà ở"},
        )
        orchid, _ = Plants.objects.get_or_create(
            slug="lan-ho-diep-noi-that",
            defaults={
                "category": category,
                "name": "Lan hồ điệp nội thất",
                "care_level": CareLevel.DIFFICULT,
                "light_requirement": LightRequirement.MEDIUM_LIGHT,
                "care_guide": "Giữ ẩm nhẹ, tránh nắng gắt, kiểm tra rễ mỗi tuần.",
            },
        )
        orchid_detail, _ = PlantsDetail.objects.get_or_create(
            sku="DEMO-ORCHID-M",
            defaults={
                "plant": orchid,
                "size": "M",
                "sale_price": Decimal("680000.00"),
                "rental_price": Decimal("190000.00"),
                "stock_quantity": 10,
            },
        )
        fiddle_detail = PlantsDetail.objects.filter(sku="DEMO-FIDDLE-L").first() or orchid_detail
        snake_detail = PlantsDetail.objects.filter(sku="DEMO-SNAKE-M").first() or orchid_detail

        # 3. Tạo đơn mua + vận đơn mẫu ở nhiều trạng thái khác nhau để test Admin & Shipper
        po_specs = [
            ("PL-DEMO-SHIP-01", PurchaseOrder.OrderStatus.DELIVERING, "120 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh", "Chị Ngọc Anh", "0909001001", ShipPlants.ShipStatus.PENDING, None, Decimal("389000.00")),
            ("PL-DEMO-SHIP-02", PurchaseOrder.OrderStatus.DELIVERING, "45 Nguyễn Thị Thập, Quận 7, TP. Hồ Chí Minh", "Anh Quốc Bảo", "0909001002", ShipPlants.ShipStatus.PENDING, None, Decimal("0.00")),
            ("PL-DEMO-SHIP-03", PurchaseOrder.OrderStatus.DELIVERING, "01 Võ Văn Ngân, TP. Thủ Đức, TP. Hồ Chí Minh", "Chị Thanh Hà", "0909001003", ShipPlants.ShipStatus.PENDING, None, Decimal("549000.00")),
            ("PL-DEMO-SHIP-04", PurchaseOrder.OrderStatus.DELIVERING, "88 Pasteur, Quận 1, TP. Hồ Chí Minh", "Anh Minh Quân", "0909001004", ShipPlants.ShipStatus.ASSIGNED, staff_by_email.get("khanhdaubo@gmail.com"), Decimal("248000.00")),
            ("PL-DEMO-SHIP-05", PurchaseOrder.OrderStatus.DELIVERING, "210 Điện Biên Phủ, Quận 3, TP. Hồ Chí Minh", "Công ty Khải Minh", "0909001005", ShipPlants.ShipStatus.SHIPPING, staff_by_email.get("khanhdaubo@gmail.com"), Decimal("680000.00")),
            ("PL-DEMO-SHIP-06", PurchaseOrder.OrderStatus.DELIVERING, "15 Phú Mỹ Hưng, Quận 7, TP. Hồ Chí Minh", "Chị Lan Phương", "0909001006", ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM, staff_by_email.get("shipper.nam@plantify.test"), Decimal("389000.00")),
            ("PL-DEMO-SHIP-07", PurchaseOrder.OrderStatus.COMPLETED, "22 Hai Bà Trưng, Quận 1, TP. Hồ Chí Minh", "Anh Tuấn Kiệt", "0909001007", ShipPlants.ShipStatus.DELIVERED, staff_by_email.get("khanhdaubo@gmail.com"), Decimal("0.00")),
        ]

        for order_code, po_status, address, recipient, phone, ship_status, staff_obj, cod in po_specs:
            po, po_created = PurchaseOrder.objects.get_or_create(
                order_code=order_code,
                defaults={
                    "user": customer,
                    "checkout_key": uuid4(),
                    "total_amount": cod if cod > 0 else Decimal("549000.00"),
                    "shipping_fee": Decimal("20000.00"),
                    "status": po_status,
                    "shipping_address": address,
                    "recipient_name": recipient,
                    "recipient_phone": phone,
                    "notes": "Đơn dữ liệu mẫu để kiểm thử điều phối vận chuyển.",
                },
            )
            if po_created:
                PurchaseOrderDetail.objects.create(
                    purchase_order=po,
                    plant_detail=fiddle_detail,
                    quantity=1,
                    unit_price=fiddle_detail.sale_price,
                    total_price=fiddle_detail.sale_price,
                )
                Transaction.objects.create(
                    user=customer,
                    purchase_order=po,
                    transaction_code=f"TX-{order_code}",
                    amount=po.total_amount,
                    payment_method=Transaction.PaymentMethod.CASH if cod > 0 else Transaction.PaymentMethod.VNPAY,
                    status=Transaction.TransactionStatus.SUCCESS if cod == 0 else Transaction.TransactionStatus.PENDING,
                )

            if not ShipPlants.objects.filter(purchase_order=po).exists():
                ShipPlants.objects.create(
                    purchase_order=po,
                    staff=staff_obj,
                    ship_code=f"SHIP-{order_code[-2:]}",
                    ship_type=ShipPlants.ShipType.PURCHASE,
                    status=ship_status,
                    scheduled_date=now + timedelta(hours=3),
                    assigned_at=now if staff_obj else None,
                    delivered_date=now - timedelta(hours=1) if ship_status in (ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM, ShipPlants.ShipStatus.DELIVERED) else None,
                    confirmed_date=now if ship_status == ShipPlants.ShipStatus.DELIVERED else None,
                    delivery_address=address,
                    recipient_name=recipient,
                    recipient_phone=phone,
                    cod_amount=cod,
                    cod_collected=cod if ship_status in (ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM, ShipPlants.ShipStatus.DELIVERED) else Decimal("0.00"),
                    proof_image="/images/home/hero-living-room.webp" if ship_status in (ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM, ShipPlants.ShipStatus.DELIVERED) else "",
                    shipper_notes="Đã giao tận nơi, cây nguyên vẹn." if ship_status in (ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM, ShipPlants.ShipStatus.DELIVERED) else "",
                )

        # 4. Tạo các Hợp đồng thuê + Lịch chăm sóc mẫu (bao gồm cả hợp đồng sắp hết hạn để test Scheduler)
        rental_specs = [
            ("RO-DEMO-001", "HD-DEMO-001", "68 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh", "Công ty Sáng Tạo Xanh", "0909555001", orchid_detail, -10, 80),
            ("RO-DEMO-002", "HD-DEMO-002", "145 Võ Văn Tần, Quận 3, TP. Hồ Chí Minh", "Quán Cà Phê Lá", "0909555002", fiddle_detail, -5, 175),
            ("RO-DEMO-003", "HD-DEMO-003", "18 Kha Vạn Cân, TP. Thủ Đức, TP. Hồ Chí Minh", "Studio Kiến Trúc An", "0909555003", snake_detail, -2, 118),
            ("RO-DEMO-EXP-004", "HD-DEMO-EXP-004", "33 Lê Lợi, Quận 1, TP. Hồ Chí Minh", "Showroom Nội Thất Mộc", "0909555004", fiddle_detail, -31, -1),
        ]

        contracts_by_code: dict[str, RentalContract] = {}
        for ro_code, hd_code, address, recipient, phone, plant_detail, start_off, end_off in rental_specs:
            start_d = today + timedelta(days=start_off)
            end_d = today + timedelta(days=end_off)
            ro, ro_created = RentalOrder.objects.get_or_create(
                order_code=ro_code,
                defaults={
                    "user": customer,
                    "start_date": start_d,
                    "end_date": end_d,
                    "total_rental_amount": plant_detail.rental_price * 2,
                    "deposit_amount": plant_detail.sale_price,
                    "status": RentalOrder.RentalStatus.ACTIVE,
                    "delivery_address": address,
                    "recipient_name": recipient,
                    "recipient_phone": phone,
                    "notes": "Hợp đồng thuê mẫu để test lịch chăm sóc & điều phối.",
                },
            )
            if ro_created:
                RentalOrderDetail.objects.create(
                    rental_order=ro,
                    plant_detail=plant_detail,
                    quantity=2,
                    rental_price=plant_detail.rental_price,
                    rental_duration_days=max(30, (end_d - start_d).days),
                    total_price=plant_detail.rental_price * 2,
                )

            contract, _ = RentalContract.objects.get_or_create(
                contract_code=hd_code,
                defaults={
                    "rental_order": ro,
                    "signed_date": now - timedelta(days=max(1, abs(start_off))),
                    "start_date": start_d,
                    "end_date": end_d,
                    "total_value": ro.total_rental_amount,
                    "deposit_amount": ro.deposit_amount,
                    "status": RentalContract.ContractStatus.ACTIVE,
                    "terms_and_conditions": "Điều khoản chăm sóc & bảo trì định kỳ Plantify.",
                },
            )
            contracts_by_code[hd_code] = contract

        # Sinh lịch cho HD-DEMO-001 và tạo một số task trạng thái đa dạng để test ngay trên UI
        c1 = contracts_by_code["HD-DEMO-001"]
        if not c1.maintenance_tasks.exists():
            tasks_c1 = generate_maintenance_schedule(c1, auto_assign_days=7)
            if tasks_c1:
                # Chuyển task đầu thành Đang thực hiện cho NV khanhchodien@gmail.com
                t0 = tasks_c1[0]
                t0.staff = staff_by_email.get("khanhchodien@gmail.com")
                t0.assigned_at = now - timedelta(hours=2)
                t0.status = MaintenanceTask.TaskStatus.IN_PROGRESS
                t0.save(update_fields=["staff", "assigned_at", "status", "updated_at"])

            # Thêm 1 task lịch sử đã hoàn thành tuần trước
            MaintenanceTask.objects.create(
                rental_contract=c1,
                staff=staff_by_email.get("khanhchodien@gmail.com"),
                task_code="MT-DEMO-DONE-01",
                task_type=MaintenanceTask.TaskType.PERIODIC_CARE,
                title=f"Chăm sóc định kỳ đầu kỳ - {c1.contract_code}",
                scheduled_date=timezone.make_aware(datetime.combine(today - timedelta(days=3), time(hour=9)), tz),
                assigned_at=now - timedelta(days=4),
                completed_date=now - timedelta(days=3),
                status=MaintenanceTask.TaskStatus.COMPLETED,
                health_status=MaintenanceTask.HealthStatus.GOOD,
                proof_image="/images/home/product-monstera.webp",
                notes="Đã tưới, lau lá và bón phân hữu cơ.",
            )

        # HD-DEMO-002: tạo task sự cố 48h chưa gán nhân viên + lịch định kỳ để test nút "Phân công tự động"
        c2 = contracts_by_code["HD-DEMO-002"]
        if not c2.maintenance_tasks.exists():
            MaintenanceTask.objects.create(
                rental_contract=c2,
                staff=None,
                task_code="MT-DEMO-ISSUE-01",
                task_type=MaintenanceTask.TaskType.ISSUE_CHECK,
                title=f"Kiểm tra cây vàng lá (48h) - {c2.contract_code}",
                scheduled_date=timezone.make_aware(datetime.combine(today + timedelta(days=1), time(hour=10)), tz),
                status=MaintenanceTask.TaskStatus.SCHEDULED,
                notes="Khách báo 1 cây Bàng Singapore có dấu hiệu rụng lá ở góc quầy pha chế.",
            )
            MaintenanceTask.objects.create(
                rental_contract=c2,
                staff=None,
                task_code="MT-DEMO-WAIT-02",
                task_type=MaintenanceTask.TaskType.PERIODIC_CARE,
                title=f"Chăm sóc định kỳ lần 1 - {c2.contract_code}",
                scheduled_date=timezone.make_aware(datetime.combine(today + timedelta(days=2), time(hour=9)), tz),
                status=MaintenanceTask.TaskStatus.SCHEDULED,
                notes="Chờ bấm Phân công tự động.",
            )

        # HD-DEMO-003: gán sẵn 1 task cho nhân viên WARRANTY (khanhchocho@gmail.com) để test Staff Portal
        c3 = contracts_by_code["HD-DEMO-003"]
        if not c3.maintenance_tasks.exists():
            MaintenanceTask.objects.create(
                rental_contract=c3,
                staff=staff_by_email.get("khanhchocho@gmail.com"),
                task_code="MT-DEMO-WAR-01",
                task_type=MaintenanceTask.TaskType.PERIODIC_CARE,
                title=f"Chăm sóc định kỳ lần 1 - {c3.contract_code}",
                scheduled_date=timezone.make_aware(datetime.combine(today + timedelta(days=1), time(hour=14)), tz),
                assigned_at=now,
                status=MaintenanceTask.TaskStatus.SCHEDULED,
                notes="Khách ưu tiên ghé buổi chiều.",
            )

        self.stdout.write(
            self.style.SUCCESS(
                "Đã nạp dữ liệu mẫu thành công: "
                f"{Staff.objects.count()} nhân viên, "
                f"{ShipPlants.objects.count()} vận đơn, "
                f"{RentalContract.objects.count()} hợp đồng thuê, "
                f"{MaintenanceTask.objects.count()} lịch chăm sóc."
            )
        )
