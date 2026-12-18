"""Thông báo theo thay đổi trạng thái: đơn mua, đơn thuê, gia hạn và việc giao cho nhân viên.

Các sự kiện riêng của nghiệp vụ (hóa đơn tháng, mua lại cây, quyết toán) gọi `notify` trực tiếp trong service.
"""
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver

from apps.notifications import messages as M
from apps.notifications.services import notify, notify_admins
from apps.orders.models import PurchaseOrder
from apps.rentals.models import MaintenanceTask, RentalExtension, RentalOrder, ShipPlants

ORDERS_LINK = "/orders"
RENTALS_LINK = "/orders?tab=RENTALS"
STAFF_LINK = "/staff/tasks"


def _remember(sender, instance, fields):
    if instance._state.adding or not instance.pk:
        instance._before = {}
        return
    instance._before = sender.objects.filter(pk=instance.pk).values(*fields).first() or {}


def _changed(instance, field) -> bool:
    before = getattr(instance, "_before", None)
    return before is not None and field in before and before[field] != getattr(instance, field)


@receiver(pre_save, sender=PurchaseOrder)
@receiver(pre_save, sender=RentalOrder)
@receiver(pre_save, sender=RentalExtension)
def remember_status(sender, instance, **kwargs):
    _remember(sender, instance, ["status"])


@receiver(pre_save, sender=ShipPlants)
@receiver(pre_save, sender=MaintenanceTask)
def remember_staff(sender, instance, **kwargs):
    _remember(sender, instance, ["staff_id"])


@receiver(post_save, sender=PurchaseOrder)
def purchase_order_changed(sender, instance, created, **kwargs):
    if created:
        notify_admins(kind="ORDER_NEW", title=M.ORDER_NEW(instance.order_code), link="/admin/orders")
    elif _changed(instance, "status"):
        notify(
            instance.user,
            kind="ORDER_STATUS",
            title=M.ORDER_STATUS(instance.order_code, instance.get_status_display()),
            body=M.REVIEW_INVITE if instance.status == PurchaseOrder.OrderStatus.COMPLETED else "",
            link=ORDERS_LINK,
        )


@receiver(post_save, sender=RentalOrder)
def rental_order_changed(sender, instance, created, **kwargs):
    if created:
        notify_admins(kind="RENTAL_NEW", title=M.RENTAL_NEW(instance.order_code), link="/admin/rentals")
        return
    if not _changed(instance, "status"):
        return
    Status = RentalOrder.RentalStatus
    body = M.RENTAL_STATUS_BODY.get(instance.status, "")
    if instance.status == Status.COMPLETED:
        body = f"{body} {M.REVIEW_INVITE}".strip()
    notify(
        instance.user,
        kind="RENTAL_STATUS",
        title=M.RENTAL_STATUS(instance.order_code, instance.get_status_display()),
        body=body,
        link=RENTALS_LINK,
    )


@receiver(post_save, sender=RentalExtension)
def extension_changed(sender, instance, created, **kwargs):
    contract = instance.contract
    if created:
        notify_admins(
            kind="EXTENSION_NEW",
            title=M.EXTENSION_NEW(contract.contract_code, instance.months),
            link="/admin/extensions",
        )
    elif _changed(instance, "status") and instance.status in M.EXTENSION_STATUS:
        notify(
            contract.rental_order.user,
            kind="EXTENSION_STATUS",
            title=M.EXTENSION_STATUS[instance.status](contract.contract_code),
            body=instance.reject_reason or "",
            link=RENTALS_LINK,
        )


def _assigned(instance, created) -> bool:
    return bool(instance.staff_id) and (created or _changed(instance, "staff_id"))


@receiver(post_save, sender=ShipPlants)
def shipment_assigned(sender, instance, created, **kwargs):
    if _assigned(instance, created):
        notify(
            instance.staff.user,
            kind="TASK_ASSIGNED",
            title=M.SHIPMENT_ASSIGNED(instance.get_ship_type_display(), instance.ship_code),
            link=STAFF_LINK,
        )


@receiver(post_save, sender=MaintenanceTask)
def care_assigned(sender, instance, created, **kwargs):
    if _assigned(instance, created):
        notify(
            instance.staff.user,
            kind="TASK_ASSIGNED",
            title=M.CARE_ASSIGNED(instance.task_code, f"{instance.scheduled_date:%d/%m/%Y}" if instance.scheduled_date else ""),
            link=STAFF_LINK,
        )
