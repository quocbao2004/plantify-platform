"""Lịch làm việc theo tuần: chuyến giao nhận và lượt chăm sóc của từng nhân viên."""
from datetime import date, timedelta

from django.db.models import Q
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.accounts.constants.choices import UserRole
from apps.accounts.models import Staff
from apps.rentals.models import MaintenanceTask, ShipPlants
from apps.rentals.services.asset_assignment import EDITABLE_SHIPMENT
from apps.rentals.services.staff_report import shipment_reference
from apps.rentals.services.task_assignment import extract_district_from_address, staff_matches_district

WEEK_DAYS = 7

# Việc chưa làm xong mà đã qua ngày hẹn thì là trễ hẹn.
TODO_SHIPMENT = (
    ShipPlants.ShipStatus.PENDING,
    ShipPlants.ShipStatus.ASSIGNED,
    ShipPlants.ShipStatus.SHIPPING,
)
TODO_CARE = (MaintenanceTask.TaskStatus.SCHEDULED, MaintenanceTask.TaskStatus.IN_PROGRESS)


def week_start(day: date) -> date:
    return day - timedelta(days=day.weekday())


def _shipment_item(shipment: ShipPlants, today: date) -> dict:
    day = timezone.localdate(shipment.planned_at)
    return {
        "id": shipment.pk,
        "kind": "SHIPMENT",
        "code": shipment.ship_code,
        "type": shipment.ship_type,
        "status": shipment.status,
        "staff": shipment.staff_id,
        "date": day,
        # Đơn mua chỉ hẹn theo ngày: giờ lưu lại là lúc phân công, không phải giờ hẹn khách.
        "time": None if shipment.ship_type == ShipPlants.ShipType.PURCHASE else _clock(shipment.scheduled_date),
        "reference": shipment_reference(shipment),
        "customer": shipment.recipient_name,
        "phone": shipment.recipient_phone,
        "address": shipment.delivery_address,
        "overdue": day < today and shipment.status in TODO_SHIPMENT,
        "editable": shipment.status in EDITABLE_SHIPMENT,
    }


def _care_item(task: MaintenanceTask, today: date) -> dict:
    day = timezone.localdate(task.scheduled_date)
    order = task.rental_contract.rental_order
    return {
        "id": task.pk,
        "kind": "CARE",
        "code": task.task_code,
        "type": task.task_type,
        "status": task.status,
        "staff": task.staff_id,
        "date": day,
        "time": _clock(task.scheduled_date),
        "reference": task.rental_contract.contract_code,
        "customer": order.recipient_name,
        "phone": order.recipient_phone,
        "address": order.delivery_address,
        "overdue": day < today and task.status in TODO_CARE,
        "editable": task.status == MaintenanceTask.TaskStatus.SCHEDULED,
    }


def _clock(value) -> str | None:
    return timezone.localtime(value).strftime("%H:%M") if value else None


def week_schedule(day: date | None = None, *, staff: Staff | None = None) -> dict:
    """Lịch của tuần (thứ Hai đến Chủ nhật) chứa `day`; mặc định tuần này.

    Có `staff` thì chỉ lấy việc của người đó; không thì lấy mọi nhân viên kèm việc chưa có người nhận.
    """
    today = timezone.localdate()
    start = week_start(day or today)
    end = start + timedelta(days=WEEK_DAYS - 1)

    shipments = (
        ShipPlants.objects.annotate(planned_at=Coalesce("scheduled_date", "created_at"))
        .filter(planned_at__date__gte=start, planned_at__date__lte=end)
        .exclude(status=ShipPlants.ShipStatus.CANCELLED)
        .select_related("purchase_order", "rental_contract")
    )
    visits = (
        MaintenanceTask.objects.filter(scheduled_date__date__gte=start, scheduled_date__date__lte=end)
        .exclude(status=MaintenanceTask.TaskStatus.CANCELLED)
        .select_related("rental_contract__rental_order")
    )
    if staff is not None:
        shipments = shipments.filter(staff=staff)
        visits = visits.filter(staff=staff)

    items = [_shipment_item(s, today) for s in shipments] + [_care_item(v, today) for v in visits]
    # Việc không có giờ hẹn xếp cuối ngày.
    items.sort(key=lambda item: (item["date"], item["time"] or "99:99", item["code"]))
    return {
        "start": start,
        "end": end,
        "today": today,
        "days": [start + timedelta(days=offset) for offset in range(WEEK_DAYS)],
        "items": items,
    }


def team_week_schedule(day: date | None = None) -> dict:
    """Lịch tuần của cả đội cho quản lý, kèm danh sách nhân viên để dựng từng dòng của bảng."""
    schedule = week_schedule(day)
    # Người đã nghỉ hoặc đổi vai trò vẫn hiện nếu còn việc trong tuần, để việc không bị khuất.
    working = {item["staff"] for item in schedule["items"] if item["staff"]}
    team = list(
        Staff.objects.filter(Q(user__role=UserRole.DELIVERY, user__is_active=True) | Q(pk__in=working))
        .select_related("user")
        .order_by("user__full_name", "staff_code")
    )
    for item in schedule["items"]:
        district = extract_district_from_address(item["address"])
        item["area_staff"] = [member.pk for member in team if staff_matches_district(member, district)]
    return {
        **schedule,
        "staff": [
            {
                "id": member.pk,
                "staff_code": member.staff_code,
                "name": member.user.full_name or member.user.email,
                "is_available": member.is_available and member.user.is_active,
                "max_daily_tasks": member.max_daily_tasks,
                "service_areas": member.service_areas or [],
            }
            for member in team
        ],
    }
