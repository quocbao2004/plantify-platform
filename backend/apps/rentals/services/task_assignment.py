import logging
import re
from datetime import date, datetime
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone

from apps.accounts.constants.choices import UserRole
from apps.accounts.models import Staff
from apps.orders.constants.shipping import (
    HCMC_DISTRICT_SHIPPING_FEES,
    _normalize_text,
)
from apps.orders.models import PurchaseOrder
from apps.rentals.models import MaintenanceTask, ShipPlants

logger = logging.getLogger("plantify")

ACTIVE_SHIP_STATUSES = (
    ShipPlants.ShipStatus.ASSIGNED,
    ShipPlants.ShipStatus.SHIPPING,
    ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM,
)

ACTIVE_MAINTENANCE_STATUSES = (
    MaintenanceTask.TaskStatus.SCHEDULED,
    MaintenanceTask.TaskStatus.IN_PROGRESS,
)

# Sort longest first so "quan 10"/"quan 11"/"quan 12" match before "quan 1"
_KNOWN_NORMALIZED_DISTRICTS = sorted(
    HCMC_DISTRICT_SHIPPING_FEES.keys(),
    key=len,
    reverse=True,
)


def extract_district_from_address(address: str) -> str | None:
    """Extract normalized HCMC district name from a free-text address."""
    if not address:
        return None
    normalized_address = _normalize_text(address)
    for district in _KNOWN_NORMALIZED_DISTRICTS:
        pattern = rf"(?:^|[\s,/\-\.])({re.escape(district)})(?:$|[\s,/\-\.])"
        if re.search(pattern, normalized_address):
            return district
        # Support "thu duc" without "tp." prefix
        if district.startswith("tp. "):
            short_name = district[4:].strip()
            short_pattern = rf"(?:^|[\s,/\-\.])({re.escape(short_name)})(?:$|[\s,/\-\.])"
            if re.search(short_pattern, normalized_address):
                return district
    return None


def _staff_matches_district(staff: Staff, normalized_district: str | None) -> bool:
    if not normalized_district or not staff.service_areas:
        return False
    normalized_areas = {_normalize_text(area) for area in staff.service_areas if area}
    return normalized_district in normalized_areas


def _count_staff_loads(staff_ids: list, target_date: date) -> tuple[dict, dict]:
    """Return (daily_loads, total_open_loads) keyed by staff.id."""
    if not staff_ids:
        return {}, {}

    daily_loads = {sid: 0 for sid in staff_ids}
    total_loads = {sid: 0 for sid in staff_ids}

    ship_daily = (
        ShipPlants.objects.filter(staff_id__in=staff_ids, status__in=ACTIVE_SHIP_STATUSES)
        .filter(Q(scheduled_date__date=target_date) | Q(scheduled_date__isnull=True, created_at__date=target_date))
        .values("staff_id")
        .annotate(cnt=Count("id"))
    )
    for row in ship_daily:
        daily_loads[row["staff_id"]] += row["cnt"]

    maint_daily = (
        MaintenanceTask.objects.filter(
            staff_id__in=staff_ids,
            status__in=ACTIVE_MAINTENANCE_STATUSES,
            scheduled_date__date=target_date,
        )
        .values("staff_id")
        .annotate(cnt=Count("id"))
    )
    for row in maint_daily:
        daily_loads[row["staff_id"]] += row["cnt"]

    ship_total = (
        ShipPlants.objects.filter(staff_id__in=staff_ids, status__in=ACTIVE_SHIP_STATUSES)
        .values("staff_id")
        .annotate(cnt=Count("id"))
    )
    for row in ship_total:
        total_loads[row["staff_id"]] += row["cnt"]

    maint_total = (
        MaintenanceTask.objects.filter(staff_id__in=staff_ids, status__in=ACTIVE_MAINTENANCE_STATUSES)
        .values("staff_id")
        .annotate(cnt=Count("id"))
    )
    for row in maint_total:
        total_loads[row["staff_id"]] += row["cnt"]

    return daily_loads, total_loads


def pick_best_staff(
    *,
    eligible_roles: tuple[str, ...],
    target_date: date,
    address: str = "",
    preferred_staff_id=None,
) -> Staff | None:
    """
    Pick the best available Staff under daily capacity using:
    1. Continuity (preferred_staff_id if eligible & under daily limit)
    2. Area match (HCMC district in service_areas)
    3. Least daily load on target_date
    4. Least total open load
    5. Round-robin fairness (oldest last_assigned_at first)
    """
    candidates = list(
        Staff.objects.select_for_update(of=("self",))
        .select_related("user")
        .filter(
            is_available=True,
            user__is_active=True,
            user__role__in=eligible_roles,
        )
        .order_by("created_at")
    )
    if not candidates:
        return None

    staff_ids = [s.id for s in candidates]
    daily_loads, total_loads = _count_staff_loads(staff_ids, target_date)

    under_limit = [
        s for s in candidates if daily_loads.get(s.id, 0) < max(1, s.max_daily_tasks)
    ]
    if not under_limit:
        return None

    if preferred_staff_id:
        preferred = next((s for s in under_limit if s.id == preferred_staff_id), None)
        if preferred is not None:
            return preferred

    district = extract_district_from_address(address)
    epoch = datetime(1970, 1, 1, tzinfo=timezone.get_current_timezone())

    def sort_key(staff: Staff):
        area_match = 0 if _staff_matches_district(staff, district) else 1
        return (
            area_match,
            daily_loads.get(staff.id, 0),
            total_loads.get(staff.id, 0),
            staff.last_assigned_at or epoch,
            str(staff.id),
        )

    return min(under_limit, key=sort_key)


@transaction.atomic
def auto_assign_shipment(shipment_id, *, force: bool = False) -> ShipPlants | None:
    """
    Automatically assign an eligible delivery Staff (role=DELIVERY) to a ShipPlants record.
    """
    shipment = ShipPlants.objects.select_for_update(of=("self",)).select_related("purchase_order").get(pk=shipment_id)
    if shipment.status in (
        ShipPlants.ShipStatus.SHIPPING,
        ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM,
        ShipPlants.ShipStatus.DELIVERED,
        ShipPlants.ShipStatus.CANCELLED,
    ):
        return None
    if shipment.staff_id and not force:
        return shipment

    now = timezone.now()
    target_date = timezone.localdate(shipment.scheduled_date) if shipment.scheduled_date else timezone.localdate(now)

    staff = pick_best_staff(
        eligible_roles=(UserRole.DELIVERY,),
        target_date=target_date,
        address=shipment.delivery_address or "",
    )
    if staff is None:
        logger.info("No available delivery staff for shipment %s", shipment.ship_code)
        return None

    shipment.staff = staff
    shipment.assigned_at = now
    if not shipment.scheduled_date:
        shipment.scheduled_date = now
    if shipment.status == ShipPlants.ShipStatus.PENDING:
        shipment.status = ShipPlants.ShipStatus.ASSIGNED
    shipment.save(update_fields=["staff", "assigned_at", "scheduled_date", "status", "updated_at"])

    staff.last_assigned_at = now
    staff.save(update_fields=["last_assigned_at", "updated_at"])

    if shipment.purchase_order and shipment.purchase_order.status != PurchaseOrder.OrderStatus.DELIVERING:
        shipment.purchase_order.status = PurchaseOrder.OrderStatus.DELIVERING
        shipment.purchase_order.save(update_fields=["status", "updated_at"])

    return shipment


def delivery_staff_for_contract(contract_id):
    """Nhân viên đã giao cây (vận đơn giao gần nhất có người nhận) của hợp đồng."""
    if not contract_id:
        return None
    shipment = (
        ShipPlants.objects.filter(
            rental_contract_id=contract_id,
            ship_type=ShipPlants.ShipType.DELIVERY,
            staff__isnull=False,
        )
        .exclude(status=ShipPlants.ShipStatus.CANCELLED)
        .order_by("-delivered_date", "-scheduled_date")
        .only("staff_id")
        .first()
    )
    return shipment.staff_id if shipment else None


def care_staff_candidates(contract_ids) -> dict:
    """Dữ liệu để chọn người chăm sóc cho nhiều hợp đồng cùng lúc, chỉ tốn tối đa 2 truy vấn.

    Trả về {contract_id: (người đã giao cây, [(task_id, staff_id), ...] mới nhất trước)};
    danh sách lượt chăm chỉ nạp cho hợp đồng chưa có người giao cây.
    """
    ids = {contract_id for contract_id in contract_ids if contract_id}
    if not ids:
        return {}
    delivered_by = {}
    shipments = (
        ShipPlants.objects.filter(
            rental_contract_id__in=ids,
            ship_type=ShipPlants.ShipType.DELIVERY,
            staff__isnull=False,
        )
        .exclude(status=ShipPlants.ShipStatus.CANCELLED)
        .order_by("-delivered_date", "-scheduled_date")
        .values_list("rental_contract_id", "staff_id")
    )
    for contract_id, staff_id in shipments:
        delivered_by.setdefault(contract_id, staff_id)

    previous_tasks = {contract_id: [] for contract_id in ids}
    undelivered = ids - delivered_by.keys()
    if undelivered:
        tasks = (
            MaintenanceTask.objects.filter(rental_contract_id__in=undelivered, staff__isnull=False)
            .order_by("-completed_date", "-scheduled_date")
            .values_list("rental_contract_id", "id", "staff_id")
        )
        for contract_id, task_id, staff_id in tasks:
            previous_tasks[contract_id].append((task_id, staff_id))
    return {contract_id: (delivered_by.get(contract_id), previous_tasks[contract_id]) for contract_id in ids}


def pick_care_staff(candidates, *, exclude_task_id=None):
    """Người đã giao cây; chưa giao thì người đã chăm chuyến gần nhất (trừ chính chuyến đang xét)."""
    delivered_by, previous_tasks = candidates or (None, [])
    if delivered_by:
        return delivered_by
    return next((staff_id for task_id, staff_id in previous_tasks if task_id != exclude_task_id), None)


def care_staff_for_contract(contract_id, *, exclude_task_id=None):
    """Người phụ trách chăm sóc hợp đồng: người đã giao cây; chưa giao thì người đã chăm các chuyến trước."""
    if not contract_id:
        return None
    candidates = care_staff_candidates([contract_id]).get(contract_id)
    return pick_care_staff(candidates, exclude_task_id=exclude_task_id)


@transaction.atomic
def auto_assign_maintenance_task(task_id, *, force: bool = False) -> MaintenanceTask | None:
    """
    Automatically assign a delivery Staff to a MaintenanceTask (they also do the care visits).
    Prefers the one who delivered the contract's plants, else the staff of its earlier visits.
    """
    task = (
        MaintenanceTask.objects.select_for_update(of=("self",))
        .select_related("rental_contract__rental_order")
        .get(pk=task_id)
    )
    if task.status != MaintenanceTask.TaskStatus.SCHEDULED:
        return None
    if task.staff_id and not force:
        return task

    now = timezone.now()
    target_date = timezone.localdate(task.scheduled_date) if task.scheduled_date else timezone.localdate(now)
    address = task.rental_contract.rental_order.delivery_address if task.rental_contract_id else ""

    preferred_staff_id = care_staff_for_contract(task.rental_contract_id, exclude_task_id=task.pk)

    staff = pick_best_staff(
        eligible_roles=(UserRole.DELIVERY,),
        target_date=target_date,
        address=address,
        preferred_staff_id=preferred_staff_id,
    )
    if staff is None:
        logger.info("No available care staff for maintenance task %s", task.task_code)
        return None

    task.staff = staff
    task.assigned_at = now
    task.save(update_fields=["staff", "assigned_at", "updated_at"])

    staff.last_assigned_at = now
    staff.save(update_fields=["last_assigned_at", "updated_at"])

    return task


def auto_assign_pending_workloads(*, maintenance_horizon_days: int = 7) -> dict:
    """
    Batch auto-assign unassigned pending ShipPlants and upcoming MaintenanceTasks.
    """
    now = timezone.now()
    horizon_end = now + timezone.timedelta(days=maintenance_horizon_days)

    unassigned_shipments = list(
        ShipPlants.objects.filter(
            status=ShipPlants.ShipStatus.PENDING,
            staff__isnull=True,
        )
        .order_by("scheduled_date", "created_at")
        .values_list("id", flat=True)
    )
    assigned_shipments = 0
    for sid in unassigned_shipments:
        if auto_assign_shipment(sid) is not None:
            assigned_shipments += 1

    unassigned_tasks = list(
        MaintenanceTask.objects.filter(
            status=MaintenanceTask.TaskStatus.SCHEDULED,
            staff__isnull=True,
            scheduled_date__lte=horizon_end,
            # BR-13: hợp đồng đang tạm ngừng chăm sóc vì nợ tiền thuê.
            rental_contract__care_suspended_at__isnull=True,
        )
        .order_by("scheduled_date")
        .values_list("id", flat=True)
    )
    assigned_tasks = 0
    for tid in unassigned_tasks:
        if auto_assign_maintenance_task(tid) is not None:
            assigned_tasks += 1

    return {
        "shipments_processed": len(unassigned_shipments),
        "shipments_assigned": assigned_shipments,
        "maintenance_processed": len(unassigned_tasks),
        "maintenance_assigned": assigned_tasks,
    }
