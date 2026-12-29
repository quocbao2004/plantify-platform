"""Quản lý phân công và đổi ngày giờ của một việc ngay trên lịch làm việc."""
from datetime import date, datetime, time

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from apps.accounts.constants.choices import UserRole
from apps.accounts.models import Staff
from apps.notifications import messages as M
from apps.notifications.services import notify
from apps.notifications.signals import ORDERS_LINK, RENTALS_LINK, STAFF_LINK
from apps.orders.models import PurchaseOrder
from apps.rentals.constants.assignment import DELIVERY_DATE_LATE_ERROR
from apps.rentals.constants.delivery_failure import REDELIVERY_DATE_LATE_ERROR
from apps.rentals.constants.work_schedule import (
    CARE_AFTER_END_ERROR,
    CARE_SUNDAY_ERROR,
    CUSTOMER_JOB_NAMES,
    JOB_DATE_PAST_ERROR,
    JOB_STARTED_ERROR,
    JOB_TIME_ERROR,
    STAFF_NOT_WORKING_ERROR,
    WORK_END,
    WORK_START,
)
from apps.rentals.models import MaintenanceTask, ShipPlants
from apps.rentals.services.asset_assignment import EDITABLE_SHIPMENT
from apps.rentals.services.delivery_failure import latest_delivery_date
from apps.rentals.services.task_assignment import auto_assign_maintenance_task, auto_assign_shipment
from apps.rentals.services.work_schedule import week_schedule
from config.exceptions import BusinessRuleError, ConflictError


def _new_moment(current: datetime | None, day: date | None, clock: time | None) -> datetime | None:
    """Ngày giờ hẹn mới; None nếu không đổi. Phần không gửi lên thì giữ như cũ."""
    if day is None and clock is None:
        return None
    local = timezone.localtime(current) if current else None
    if clock is not None and not WORK_START <= clock <= WORK_END:
        raise BusinessRuleError(JOB_TIME_ERROR)
    new_day = day or (local.date() if local else timezone.localdate())
    new_clock = clock or (local.time() if local else WORK_START)
    moment = timezone.make_aware(datetime.combine(new_day, new_clock), timezone.get_current_timezone())
    if moment == current:
        return None
    if new_day < timezone.localdate():
        raise BusinessRuleError(JOB_DATE_PAST_ERROR)
    return moment


def _new_staff(current_id, staff_id) -> Staff | None:
    """Người mới nhận việc; None nếu không đổi người."""
    if staff_id is None or staff_id == current_id:
        return None
    staff = get_object_or_404(Staff.objects.select_related("user"), pk=staff_id)
    if not (staff.is_available and staff.user.is_active and staff.user.role == UserRole.DELIVERY):
        raise BusinessRuleError(STAFF_NOT_WORKING_ERROR)
    return staff


def _record_assignment(job, staff: Staff) -> None:
    now = timezone.now()
    job.staff = staff
    job.assigned_at = now
    staff.last_assigned_at = now
    staff.save(update_fields=["last_assigned_at", "updated_at"])


def _tell_staff_moved(job, code: str) -> None:
    """Đổi người thì đã có thông báo giao việc; giữ người mà đổi giờ thì phải báo riêng."""
    notify(
        job.staff.user,
        kind="TASK_RESCHEDULED",
        title=M.TASK_RESCHEDULED(code=code, moment=f"{timezone.localtime(job.scheduled_date):%H:%M %d/%m/%Y}"),
        link=STAFF_LINK,
    )


def _tell_customer_moved(user, *, job: str, code: str, old: datetime | None, new: datetime, link: str) -> None:
    # Đơn mua chỉ hẹn theo ngày: không báo giờ, và chỉnh giờ trong cùng ngày thì khách không cần biết.
    form = "%d/%m/%Y" if job == ShipPlants.ShipType.PURCHASE else "%H:%M %d/%m/%Y"
    before = timezone.localtime(old).strftime(form) if old else ""
    after = timezone.localtime(new).strftime(form)
    if before == after:
        return
    notify(
        user,
        kind="VISIT_RESCHEDULED",
        title=M.VISIT_RESCHEDULED(job=CUSTOMER_JOB_NAMES[job], code=code, moment=after),
        body=M.VISIT_RESCHEDULED_BODY(old=before) if before else "",
        link=link,
    )


def _tell_shipment_customer(shipment: ShipPlants, old: datetime | None) -> None:
    order = shipment.purchase_order
    link = ORDERS_LINK
    if order is None:
        if shipment.rental_contract is None:
            return
        order = shipment.rental_contract.rental_order
        link = RENTALS_LINK
    _tell_customer_moved(
        order.user, job=shipment.ship_type, code=order.order_code, old=old, new=shipment.scheduled_date, link=link
    )


@transaction.atomic
def plan_shipment(pk, *, staff_id=None, day: date | None = None, clock: time | None = None) -> ShipPlants:
    shipment = get_object_or_404(ShipPlants.objects.select_for_update(of=("self",)), pk=pk)
    if shipment.status not in EDITABLE_SHIPMENT:
        raise ConflictError(JOB_STARTED_ERROR)
    staff = _new_staff(shipment.staff_id, staff_id)
    old_moment = shipment.scheduled_date
    moment = _new_moment(old_moment, day, clock)
    if staff is None and moment is None:
        return shipment

    if moment is not None:
        if shipment.ship_type == ShipPlants.ShipType.DELIVERY and shipment.rental_contract_id:
            _ensure_delivery_in_time(shipment.rental_contract.rental_order, timezone.localdate(moment))
        shipment.scheduled_date = moment
    if staff is not None:
        _record_assignment(shipment, staff)
        # Người mới phải tự bấm "Nhận đơn".
        shipment.accepted_by = None
        shipment.accepted_at = None
        shipment.status = ShipPlants.ShipStatus.ASSIGNED
        if shipment.scheduled_date is None:
            shipment.scheduled_date = timezone.now()
    shipment.save()

    order = shipment.purchase_order
    if staff is not None and order and order.status != PurchaseOrder.OrderStatus.DELIVERING:
        order.status = PurchaseOrder.OrderStatus.DELIVERING
        order.save(update_fields=["status", "updated_at"])
    if staff is None and shipment.staff_id:
        _tell_staff_moved(shipment, shipment.ship_code)
    if moment is not None:
        _tell_shipment_customer(shipment, old_moment)
    return shipment


def _ensure_delivery_in_time(order, day: date) -> None:
    latest = latest_delivery_date(order)
    if day <= latest:
        return
    if latest == order.start_date:
        raise BusinessRuleError(DELIVERY_DATE_LATE_ERROR)
    raise BusinessRuleError(REDELIVERY_DATE_LATE_ERROR.format(date=latest.strftime("%d/%m/%Y")))


@transaction.atomic
def plan_care(pk, *, staff_id=None, day: date | None = None, clock: time | None = None) -> MaintenanceTask:
    task = get_object_or_404(
        MaintenanceTask.objects.select_for_update(of=("self",)).select_related("rental_contract__rental_order"), pk=pk
    )
    if task.status != MaintenanceTask.TaskStatus.SCHEDULED:
        raise ConflictError(JOB_STARTED_ERROR)
    staff = _new_staff(task.staff_id, staff_id)
    old_moment = task.scheduled_date
    moment = _new_moment(old_moment, day, clock)
    if staff is None and moment is None:
        return task

    if moment is not None:
        new_day = timezone.localdate(moment)
        if new_day.weekday() == 6:
            raise BusinessRuleError(CARE_SUNDAY_ERROR)
        end = task.rental_contract.end_date
        if end and new_day > end:
            raise BusinessRuleError(CARE_AFTER_END_ERROR.format(date=end.strftime("%d/%m/%Y")))
        # Chỉ tính là dời lịch khi sang ngày khác; chỉnh giờ trong ngày không mất lượt dời của khách (BR-26).
        if new_day != timezone.localdate(task.scheduled_date):
            task.reschedule_count += 1
        task.scheduled_date = moment
    if staff is not None:
        _record_assignment(task, staff)
    task.save()
    if staff is None and task.staff_id:
        _tell_staff_moved(task, task.task_code)
    if moment is not None:
        order = task.rental_contract.rental_order
        _tell_customer_moved(
            order.user, job="CARE", code=order.order_code, old=old_moment, new=moment, link=RENTALS_LINK
        )
    return task


def auto_assign_week(day: date | None = None) -> dict:
    """Tự chọn người cho các việc chưa có ai trong tuần đang xem."""
    jobs = [item for item in week_schedule(day)["items"] if item["staff"] is None and item["editable"]]
    # BR-13: hợp đồng nợ tiền thuê đang tạm ngừng chăm sóc thì chưa cử người đến.
    suspended = set(
        MaintenanceTask.objects.filter(
            pk__in=[item["id"] for item in jobs if item["kind"] == "CARE"],
            rental_contract__care_suspended_at__isnull=False,
        ).values_list("pk", flat=True)
    )
    assigned = 0
    for item in jobs:
        if item["id"] in suspended:
            continue
        assign = auto_assign_maintenance_task if item["kind"] == "CARE" else auto_assign_shipment
        if assign(item["id"]) is not None:
            assigned += 1
    return {"processed_count": len(jobs), "assigned_count": assigned}
