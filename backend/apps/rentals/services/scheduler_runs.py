"""Chạy lịch hằng ngày của mảng cho thuê đúng một lượt mỗi ngày, và ghi lại từng lượt."""
import logging
from datetime import datetime, time, timedelta

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.rentals.models import SchedulerRun
from apps.rentals.services.care_scheduler import run_daily_rental_schedule_cycle

logger = logging.getLogger("plantify")

Trigger = SchedulerRun.Trigger
DEFAULT_RUN_AT = time(0, 5)


def _run(trigger: str, *, assign_horizon_days: int = 7, run: SchedulerRun | None = None) -> SchedulerRun:
    run = run or SchedulerRun.objects.create(
        run_date=timezone.localdate(), trigger=trigger, started_at=timezone.now()
    )
    try:
        run.result = run_daily_rental_schedule_cycle(assign_horizon_days=assign_horizon_days)
    except Exception as exc:  # noqa: BLE001 - lượt lỗi vẫn được ghi lại cho quản lý xem
        logger.exception("Rental scheduler run %s failed", run.pk)
        run.error = f"{type(exc).__name__}: {exc}"[:2000]
    run.finished_at = timezone.now()
    run.save(update_fields=["result", "error", "finished_at", "updated_at"])
    return run


def run_manually(*, assign_horizon_days: int = 7) -> SchedulerRun:
    return _run(Trigger.MANUAL, assign_horizon_days=assign_horizon_days)


def run_scheduled_once_today(*, assign_horizon_days: int = 7) -> SchedulerRun | None:
    """Lượt tự động của hôm nay; None nếu hôm nay đã chạy rồi (khởi động lại server không chạy lại)."""
    try:
        with transaction.atomic():
            run = SchedulerRun.objects.create(
                run_date=timezone.localdate(), trigger=Trigger.SCHEDULE, started_at=timezone.now()
            )
    except IntegrityError:
        return None
    return _run(Trigger.SCHEDULE, assign_horizon_days=assign_horizon_days, run=run)


def next_run_at(now: datetime, at: time = DEFAULT_RUN_AT) -> datetime:
    """Lần chạy kế tiếp theo giờ Việt Nam."""
    local = timezone.localtime(now)
    candidate = local.replace(hour=at.hour, minute=at.minute, second=0, microsecond=0)
    if candidate <= local:
        candidate += timedelta(days=1)
    return candidate


def last_runs(limit: int = 5):
    return SchedulerRun.objects.all()[:limit]
