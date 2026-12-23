"""One care visit: the staff scans and rates each plant, then closes the visit (BR-18)."""
from datetime import datetime, time, timedelta

from django.db import transaction
from django.utils import timezone

from apps.catalog.models import PlantAsset
from apps.rentals.services.invoices import ensure_care_allowed
from apps.rentals.constants.care import (
    CARE_TOO_EARLY_ERROR,
    CODE_REQUIRED_ERROR,
    CONTRACT_NOT_ACTIVE_ERROR,
    FOLLOW_UP_AFTER_DAYS,
    FOLLOW_UP_NOTES,
    FOLLOW_UP_TITLE,
    NO_PLANTS_ERROR,
    NOTHING_CHECKED_ERROR,
    PHOTO_REQUIRED_ERROR,
    PLANT_NOT_IN_CONTRACT_ERROR,
    PLANTS_NOT_CHECKED_ERROR,
    TASK_NOT_OPEN_ERROR,
)
from apps.rentals.models import MaintenanceTask, MaintenanceTaskItem, RentalContract
from apps.rentals.services.care_scheduler import DEFAULT_CARE_HOUR, _next_workday
from apps.rentals.services.task_assignment import auto_assign_maintenance_task
from config.exceptions import BusinessRuleError, ConflictError

TaskStatus = MaintenanceTask.TaskStatus
Health = MaintenanceTask.HealthStatus
Condition = PlantAsset.HealthCondition

OPEN_TASK = (TaskStatus.SCHEDULED, TaskStatus.IN_PROGRESS)
# Thứ tự nặng dần: tình trạng cả lượt lấy theo cây tệ nhất.
SEVERITY = [Health.GOOD, Health.NEEDS_CARE, Health.DAMAGED]
HEALTHY_CONDITIONS = (Condition.EXCELLENT, Condition.FAIR)


def scanned_code(raw: str) -> str:
    """The QR printed on each plant holds `<site>/qr/<asset_code>`; staff may also type the bare code."""
    text = (raw or "").strip()
    if "/qr/" in text:
        text = text.rsplit("/qr/", 1)[1]
    return text.split("?", 1)[0].split("#", 1)[0].strip("/ ").strip()


# Lượt kiểm tra sự cố phải đến trong 48 giờ nên được làm sớm hơn ngày hẹn; các lượt khác thì không.
EARLY_ALLOWED = (MaintenanceTask.TaskType.ISSUE_CHECK,)


def ensure_care_day(task: MaintenanceTask) -> None:
    if task.task_type in EARLY_ALLOWED or not task.scheduled_date:
        return
    day = timezone.localdate(task.scheduled_date)
    if day > timezone.localdate():
        raise ConflictError(CARE_TOO_EARLY_ERROR.format(date=day.strftime("%d/%m/%Y")))


def _lock_open_task(task_id) -> MaintenanceTask:
    task = MaintenanceTask.objects.select_for_update(of=("self",)).select_related(
        "rental_contract__rental_order"
    ).get(pk=task_id)
    if task.status not in OPEN_TASK:
        raise ConflictError(TASK_NOT_OPEN_ERROR)
    if task.rental_contract.status != RentalContract.ContractStatus.ACTIVE:
        raise ConflictError(CONTRACT_NOT_ACTIVE_ERROR)
    ensure_care_day(task)
    ensure_care_allowed(task)
    return task


def _condition_after(asset: PlantAsset, health: str) -> str:
    if health == Health.DAMAGED:
        return Condition.DAMAGED
    if health == Health.NEEDS_CARE:
        return Condition.NEEDS_CARE
    # Cây khỏe giữ mức đang ghi; cây vừa hồi phục về "Bình thường".
    return asset.health_condition if asset.health_condition in HEALTHY_CONDITIONS else Condition.FAIR


@transaction.atomic
def record_plant_check(
    task: MaintenanceTask,
    *,
    code: str,
    health_status: str,
    photo: str,
    notes: str = "",
    damage_cause: str = "",
    damage_severity: str = "",
) -> MaintenanceTaskItem:
    """Save what the staff found on one scanned plant; scanning again overwrites it."""
    task = _lock_open_task(task.pk)
    code = scanned_code(code)
    if not code:
        raise BusinessRuleError(CODE_REQUIRED_ERROR)
    link = (
        task.rental_contract.rental_order.assets.select_related("asset")
        .filter(asset__asset_code__iexact=code, bought_out_at__isnull=True)
        .first()
    )
    if link is None:
        raise BusinessRuleError(PLANT_NOT_IN_CONTRACT_ERROR.format(code=code))
    asset = link.asset
    photo = (photo or "").strip()
    if not photo:
        raise BusinessRuleError(PHOTO_REQUIRED_ERROR.format(code=asset.asset_code))

    item, _ = MaintenanceTaskItem.objects.update_or_create(
        task=task,
        asset=asset,
        defaults={
            "health_status": health_status,
            "photo": photo,
            "notes": notes.strip(),
            "damage_cause": damage_cause,
            "damage_severity": damage_severity,
        },
    )
    asset.health_condition = _condition_after(asset, health_status)
    asset.last_inspected_at = timezone.now()
    asset.save(update_fields=["health_condition", "last_inspected_at", "updated_at"])

    if task.status == TaskStatus.SCHEDULED:
        task.status = TaskStatus.IN_PROGRESS
        task.save(update_fields=["status", "updated_at"])
    return item


def _schedule_follow_up(task: MaintenanceTask, codes: list[str]) -> MaintenanceTask | None:
    """Plants that need more care get an extra visit, unless one is already coming sooner."""
    contract = task.rental_contract
    today = timezone.localdate()
    visit_date = _next_workday(today + timedelta(days=FOLLOW_UP_AFTER_DAYS))
    if visit_date > contract.end_date:
        return None

    tz = timezone.get_current_timezone()
    window_end = timezone.make_aware(datetime.combine(visit_date, time.max), tz)
    coming_soon = (
        contract.maintenance_tasks.filter(status__in=OPEN_TASK, scheduled_date__lte=window_end)
        .exclude(pk=task.pk)
        .exists()
    )
    if coming_soon:
        return None

    follow_up = MaintenanceTask.objects.create(
        rental_contract=contract,
        task_type=MaintenanceTask.TaskType.FOLLOW_UP_CARE,
        title=FOLLOW_UP_TITLE.format(contract=contract.contract_code),
        scheduled_date=timezone.make_aware(datetime.combine(visit_date, time(hour=DEFAULT_CARE_HOUR)), tz),
        status=TaskStatus.SCHEDULED,
        notes=FOLLOW_UP_NOTES.format(task=task.task_code, codes=", ".join(codes)),
    )
    auto_assign_maintenance_task(follow_up.pk)
    follow_up.refresh_from_db()
    return follow_up


@transaction.atomic
def complete_care_visit(task: MaintenanceTask, *, notes: str = "") -> MaintenanceTask:
    """Close the visit once its plants are rated; a periodic visit must cover every plant."""
    task = _lock_open_task(task.pk)
    plants = {
        link.asset_id: link.asset.asset_code
        for link in task.rental_contract.rental_order.assets.select_related("asset").filter(bought_out_at__isnull=True)
    }
    if not plants:
        raise ConflictError(NO_PLANTS_ERROR)
    items = list(task.items.select_related("asset"))
    if not items:
        raise BusinessRuleError(NOTHING_CHECKED_ERROR)
    if task.task_type == MaintenanceTask.TaskType.PERIODIC_CARE:
        checked = {item.asset_id for item in items}
        missing = sorted(code for asset_id, code in plants.items() if asset_id not in checked)
        if missing:
            raise BusinessRuleError(PLANTS_NOT_CHECKED_ERROR.format(codes=", ".join(missing)))

    task.status = TaskStatus.COMPLETED
    task.completed_date = timezone.now()
    task.customer_status = MaintenanceTask.CustomerStatus.PENDING
    task.health_status = max((item.health_status for item in items), key=SEVERITY.index)
    task.proof_image = items[0].photo
    if notes.strip():
        task.notes = notes.strip()
    task.save(
        update_fields=[
            "status", "completed_date", "customer_status", "health_status", "proof_image", "notes", "updated_at",
        ]
    )

    # Cây hư hại: lập biên bản để quản lý đánh giá và đổi cây (6b).
    from apps.rentals.services.damage import open_reports_for_visit

    open_reports_for_visit(task)

    needs_care = [item.asset.asset_code for item in items if item.health_status == Health.NEEDS_CARE]
    if needs_care:
        _schedule_follow_up(task, needs_care)
    return task
