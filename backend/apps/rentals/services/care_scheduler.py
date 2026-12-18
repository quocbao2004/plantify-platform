import logging
from collections.abc import Iterable
from datetime import date, datetime, time, timedelta
from uuid import uuid4

from django.db import transaction
from django.utils import timezone

from apps.catalog.constants.choices import CareLevel
from apps.rentals.models import MaintenanceTask, RentalContract, RentalOrderDetail, ShipPlants
from apps.rentals.services.task_assignment import (
    auto_assign_maintenance_task,
    auto_assign_shipment,
)

logger = logging.getLogger("plantify")

CARE_INTERVAL_DAYS = {
    CareLevel.DIFFICULT: 7,
    CareLevel.MODERATE: 14,
    CareLevel.EASY: 28,
}
DEFAULT_CARE_INTERVAL_DAYS = 14
DEFAULT_CARE_HOUR = 9


def _next_workday(target_date: date) -> date:
    """Shift Sunday (weekday == 6) to Monday per Mon-Sat operating hours."""
    if target_date.weekday() == 6:
        return target_date + timedelta(days=1)
    return target_date


def resolve_care_interval_days(details: Iterable[RentalOrderDetail]) -> int:
    """
    BR-17: A contract with multiple plant types uses the shortest (most frequent) care interval.
    """
    intervals = [
        CARE_INTERVAL_DAYS.get(detail.plant_detail.plant.care_level, DEFAULT_CARE_INTERVAL_DAYS)
        for detail in details
        if detail.plant_detail_id and detail.plant_detail.plant_id
    ]
    return min(intervals) if intervals else DEFAULT_CARE_INTERVAL_DAYS


def resolve_contract_care_interval_days(contract: RentalContract) -> int:
    return resolve_care_interval_days(
        contract.rental_order.details.select_related("plant_detail__plant")
    )


@transaction.atomic
def generate_maintenance_schedule(
    contract: RentalContract,
    *,
    from_date: date | None = None,
    auto_assign_days: int = 7,
) -> list[MaintenanceTask]:
    """
    Generate periodic MaintenanceTasks for a RentalContract from (from_date or start_date)
    to end_date. Idempotent: avoids duplicating visits already scheduled within ±2 days.
    Auto-assigns staff for tasks falling within the next `auto_assign_days` days.
    """
    if contract.status in (RentalContract.ContractStatus.COMPLETED, RentalContract.ContractStatus.TERMINATED):
        return []

    interval_days = resolve_contract_care_interval_days(contract)
    anchor_start = from_date or contract.start_date
    if not anchor_start or not contract.end_date or anchor_start >= contract.end_date:
        return []

    existing_dates = list(
        contract.maintenance_tasks.filter(
            task_type=MaintenanceTask.TaskType.PERIODIC_CARE,
        )
        .exclude(status=MaintenanceTask.TaskStatus.CANCELLED)
        .values_list("scheduled_date", flat=True)
    )
    existing_local_dates = [timezone.localdate(dt) for dt in existing_dates if dt]

    tz = timezone.get_current_timezone()
    now = timezone.now()
    assign_cutoff = now + timedelta(days=auto_assign_days)

    created_tasks: list[MaintenanceTask] = []
    visit_index = len(existing_local_dates)
    cursor = anchor_start + timedelta(days=interval_days)

    while cursor <= contract.end_date:
        visit_date = _next_workday(cursor)
        if visit_date > contract.end_date:
            break

        already_covered = any(abs((visit_date - existing).days) <= 2 for existing in existing_local_dates)
        if not already_covered:
            visit_index += 1
            scheduled_dt = timezone.make_aware(datetime.combine(visit_date, time(hour=DEFAULT_CARE_HOUR)), tz)
            task = MaintenanceTask.objects.create(
                rental_contract=contract,
                task_code=f"MT-{uuid4().hex[:8].upper()}",
                task_type=MaintenanceTask.TaskType.PERIODIC_CARE,
                title=f"Chăm sóc định kỳ lần {visit_index} - {contract.contract_code}",
                scheduled_date=scheduled_dt,
                status=MaintenanceTask.TaskStatus.SCHEDULED,
                notes=f"Chu kỳ tự động mỗi {interval_days} ngày",
            )
            created_tasks.append(task)
            existing_local_dates.append(visit_date)

        cursor += timedelta(days=interval_days)

    for task in created_tasks:
        if task.scheduled_date <= assign_cutoff:
            auto_assign_maintenance_task(task.pk)
            task.refresh_from_db()

    return created_tasks


@transaction.atomic
@transaction.atomic
def create_issue_maintenance_task(
    contract: RentalContract,
    *,
    description: str,
    scheduled_date: datetime | None = None,
) -> MaintenanceTask:
    """
    BR-27: Customer reports weak/damaged plant -> schedule check within 48 working hours & auto-assign.
    """
    now = timezone.now()
    if scheduled_date is None:
        target_date = _next_workday(timezone.localdate(now + timedelta(days=1)))
        scheduled_date = timezone.make_aware(
            datetime.combine(target_date, time(hour=DEFAULT_CARE_HOUR)),
            timezone.get_current_timezone(),
        )

    # Một hợp đồng chỉ cần một lượt kiểm tra sự cố đang chờ: báo thêm thì ghi vào lượt đó.
    open_check = (
        contract.maintenance_tasks.select_for_update()
        .filter(task_type=MaintenanceTask.TaskType.ISSUE_CHECK, status=MaintenanceTask.TaskStatus.SCHEDULED)
        .order_by("scheduled_date")
        .first()
    )
    if open_check:
        open_check.notes = f"{open_check.notes}\n{description.strip()}".strip()
        open_check.scheduled_date = min(open_check.scheduled_date, scheduled_date)
        open_check.save(update_fields=["notes", "scheduled_date", "updated_at"])
        return open_check

    task = MaintenanceTask.objects.create(
        rental_contract=contract,
        task_code=f"MT-{uuid4().hex[:8].upper()}",
        task_type=MaintenanceTask.TaskType.ISSUE_CHECK,
        title=f"Kiểm tra cây yếu - {contract.contract_code}",
        scheduled_date=scheduled_date,
        status=MaintenanceTask.TaskStatus.SCHEDULED,
        notes=description.strip(),
    )
    auto_assign_maintenance_task(task.pk)
    task.refresh_from_db()
    return task


def cancel_future_maintenance_tasks(contract: RentalContract) -> int:
    """Cancel scheduled maintenance tasks when contract ends or is terminated."""
    return contract.maintenance_tasks.filter(
        status=MaintenanceTask.TaskStatus.SCHEDULED,
    ).update(status=MaintenanceTask.TaskStatus.CANCELLED)


@transaction.atomic
def ensure_return_shipment_for_expired_contract(contract: RentalContract) -> ShipPlants | None:
    """Create and auto-assign a RETURN ShipPlants task when an active contract reaches end_date."""
    existing = (
        ShipPlants.objects.filter(
            rental_contract=contract,
            ship_type=ShipPlants.ShipType.RETURN,
        )
        .exclude(status=ShipPlants.ShipStatus.CANCELLED)
        .first()
    )
    if existing:
        return existing

    rental_order = contract.rental_order
    return_date = _next_workday(contract.end_date)
    scheduled_dt = timezone.make_aware(
        datetime.combine(return_date, time(hour=DEFAULT_CARE_HOUR)),
        timezone.get_current_timezone(),
    )

    shipment = ShipPlants.objects.create(
        rental_contract=contract,
        ship_type=ShipPlants.ShipType.RETURN,
        status=ShipPlants.ShipStatus.PENDING,
        scheduled_date=scheduled_dt,
        delivery_address=rental_order.delivery_address,
        recipient_name=rental_order.recipient_name,
        recipient_phone=rental_order.recipient_phone,
        notes=f"Thu hồi cây tự động khi hết hạn hợp đồng {contract.contract_code}",
    )
    auto_assign_shipment(shipment.pk)
    shipment.refresh_from_db()
    return shipment


def run_daily_rental_schedule_cycle(*, assign_horizon_days: int = 7) -> dict:
    """
    Periodic cycle suitable for management command or Celery beat:
    1. Ensure return shipments for active contracts past end_date.
    2. Ensure upcoming maintenance tasks are generated & assigned within horizon.
    """
    from apps.rentals.services.care_reports import auto_confirm_care_reports
    from apps.rentals.services.damage import settle_unchallenged_compensations
    from apps.rentals.services.extensions import expire_extensions, send_expiry_reminders
    from apps.rentals.services.returns import auto_confirm_returns
    from apps.rentals.services.task_assignment import auto_assign_pending_workloads

    from apps.rentals.services.invoices import (
        ensure_schedules_for_active_contracts,
        issue_due_invoices,
        process_overdue_invoices,
    )

    # Gia hạn chưa duyệt / chưa trả tới ngày cuối thì hết hiệu lực, trước khi tạo vận đơn thu hồi.
    extensions_expired = expire_extensions()
    # Hóa đơn tháng (BR-12) và nợ quá hạn (BR-13) chạy trước: chấm dứt do nợ thì thu hồi ngay trong lượt này.
    ensure_schedules_for_active_contracts()
    invoices_issued = issue_due_invoices()
    overdue = process_overdue_invoices()

    today = timezone.localdate()
    expiring_contracts = RentalContract.objects.select_related("rental_order").filter(
        status=RentalContract.ContractStatus.ACTIVE,
        end_date__lte=today,
    )
    returns_created = 0
    for contract in expiring_contracts:
        has_active_return = ShipPlants.objects.filter(
            rental_contract=contract,
            ship_type=ShipPlants.ShipType.RETURN,
        ).exclude(status=ShipPlants.ShipStatus.CANCELLED).exists()
        if not has_active_return:
            ensure_return_shipment_for_expired_contract(contract)
            returns_created += 1

    active_contracts = RentalContract.objects.select_related("rental_order").filter(
        status=RentalContract.ContractStatus.ACTIVE,
        end_date__gt=today,
    )
    tasks_generated = 0
    for contract in active_contracts:
        tasks_generated += len(generate_maintenance_schedule(contract, auto_assign_days=assign_horizon_days))

    assignment_stats = auto_assign_pending_workloads(maintenance_horizon_days=assign_horizon_days)
    return {
        "reports_auto_confirmed": auto_confirm_care_reports(),
        "compensations_settled": settle_unchallenged_compensations(),
        "returns_auto_confirmed": auto_confirm_returns(),
        "extensions_expired": extensions_expired,
        "invoices_issued": invoices_issued,
        "invoice_reminders_sent": overdue["reminders_sent"],
        "contracts_care_suspended": overdue["care_suspended"],
        "contracts_terminated_for_debt": overdue["terminated"],
        "expiry_reminders_sent": send_expiry_reminders(),
        "returns_created": returns_created,
        "tasks_generated": tasks_generated,
        **assignment_stats,
    }
