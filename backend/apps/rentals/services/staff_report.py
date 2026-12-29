"""Work report for one staff member: finished trips and care visits in a period."""
from collections import Counter
from datetime import date, timedelta

from django.db.models import Count
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.accounts.models import Staff
from apps.rentals.constants.delivery_failure import FAILURE_NOTE
from apps.rentals.models import MaintenanceTask, MaintenanceTaskItem, ShipPlants

PERIOD_TODAY = "today"
PERIOD_7_DAYS = "7d"
PERIOD_MONTH = "month"
PERIODS = (PERIOD_TODAY, PERIOD_7_DAYS, PERIOD_MONTH)

DONE_SHIPMENT = (ShipPlants.ShipStatus.DELIVERED, ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM)
FAILURE_PREFIX = FAILURE_NOTE.split("{", 1)[0]
MAX_ROWS = 100


def period_range(period: str, today: date | None = None) -> tuple[date, date]:
    today = today or timezone.localdate()
    if period == PERIOD_7_DAYS:
        return today - timedelta(days=6), today
    if period == PERIOD_MONTH:
        return today.replace(day=1), today
    return today, today


def staff_work_report(staff: Staff, period: str) -> dict:
    start, end = period_range(period)
    shipments = (
        ShipPlants.objects.filter(staff=staff)
        .annotate(done_at=Coalesce("delivered_date", "confirmed_date", "updated_at"))
        .filter(done_at__date__gte=start, done_at__date__lte=end)
        .select_related("rental_contract", "purchase_order")
    )
    finished = [s for s in shipments if s.status in DONE_SHIPMENT]
    # Giao không thành thì vận đơn bị hủy kèm ghi chú "Giao không thành lần ...".
    failed = [
        s for s in shipments
        if s.status == ShipPlants.ShipStatus.CANCELLED and (s.admin_notes or "").startswith(FAILURE_PREFIX)
    ]
    by_type = Counter(s.ship_type for s in finished)

    visits = list(
        MaintenanceTask.objects.filter(
            staff=staff,
            status=MaintenanceTask.TaskStatus.COMPLETED,
            completed_date__date__gte=start,
            completed_date__date__lte=end,
        )
        .select_related("rental_contract")
        .annotate(plants=Count("items"))
        .order_by("-completed_date")
    )
    health = Counter(
        MaintenanceTaskItem.objects.filter(task__in=[visit.pk for visit in visits])
        .values_list("health_status", flat=True)
    )

    rows = [
        {
            "kind": "SHIPMENT",
            "code": s.ship_code,
            "type": s.ship_type,
            "type_display": s.get_ship_type_display(),
            "reference": shipment_reference(s),
            "customer": s.recipient_name,
            "done_at": s.done_at,
            "result": s.get_status_display(),
            "failed": s in failed,
        }
        for s in finished + failed
    ] + [
        {
            "kind": "CARE",
            "code": visit.task_code,
            "type": visit.task_type,
            "type_display": visit.get_task_type_display(),
            "reference": visit.rental_contract.contract_code,
            "customer": "",
            "done_at": visit.completed_date,
            "result": visit.get_health_status_display() if visit.health_status else "",
            "plants": visit.plants,
            "failed": False,
        }
        for visit in visits
    ]
    rows.sort(key=lambda row: row["done_at"], reverse=True)

    return {
        "period": period,
        "start": start,
        "end": end,
        "summary": {
            "deliveries": by_type[ShipPlants.ShipType.DELIVERY] + by_type[ShipPlants.ShipType.PURCHASE],
            "recalls": by_type[ShipPlants.ShipType.RETURN],
            "replacements": by_type[ShipPlants.ShipType.REPLACEMENT],
            "failed_deliveries": len(failed),
            "care_visits": len(visits),
            "plants_checked": sum(health.values()),
            "plants_good": health[MaintenanceTask.HealthStatus.GOOD],
            "plants_need_care": health[MaintenanceTask.HealthStatus.NEEDS_CARE],
            "plants_damaged": health[MaintenanceTask.HealthStatus.DAMAGED],
        },
        "rows": rows[:MAX_ROWS],
    }


def shipment_reference(shipment: ShipPlants) -> str:
    if shipment.rental_contract_id:
        return shipment.rental_contract.contract_code
    if shipment.purchase_order_id:
        return getattr(shipment.purchase_order, "order_code", "") or ""
    return ""
