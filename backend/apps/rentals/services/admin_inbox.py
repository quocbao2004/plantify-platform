"""Việc đang chờ quản lý, gom từ mọi trang của mảng thuê (đơn, giao nhận, chăm sóc, hư hỏng, gia hạn,
hóa đơn, thu hồi, quyết toán) và xếp theo hạn: quản lý mở một trang là biết hôm nay phải làm gì trước.

Mỗi việc có `link` tới đúng trang xử lý; `order_id` mở thẳng chi tiết đơn ở trang Đơn thuê.
"""
from datetime import datetime, time, timedelta

from django.db.models import Sum
from django.utils import timezone

from apps.rentals.constants.orders import SURVEY_MIN_PLANTS
from apps.rentals.services.asset_assignment import awaiting_redelivery
from apps.rentals.models import (
    DepositSettlement,
    MaintenanceTask,
    PlantDamageReport,
    RentalExtension,
    RentalInvoice,
    RentalOrder,
    RentalReturn,
    ShipPlants,
)

# Nhóm hiển thị theo chặng của hợp đồng.
GROUP_RENT, GROUP_CARE, GROUP_BILLING, GROUP_CLOSING = "RENT", "CARE", "BILLING", "CLOSING"
CARE_ASSIGN_HORIZON_DAYS = 7

LINKS = {
    "REVIEW_ORDER": "/admin/rentals",
    "ASSIGN_PLANTS": "/admin/rentals",
    "REDELIVER": "/admin/rentals",
    "ASSIGN_SHIPMENT": "/admin/shipping",
    "ASSIGN_CARE": "/admin/maintenance",
    "OVERDUE_CARE": "/admin/maintenance",
    "CARE_DISPUTED": "/admin/maintenance",
    "ASSESS_DAMAGE": "/admin/damage",
    "COMPENSATION_COMPLAINT": "/admin/damage",
    "REVIEW_EXTENSION": "/admin/extensions",
    "OVERDUE_INVOICE": "/admin/invoices",
    "RETURN_DISPUTED": "/admin/closings",
    "REFUND_DEPOSIT": "/admin/closings",
}


def _iso(value):
    if value is None:
        return None
    return value.isoformat()


def _item(kind, group, *, code, subject="", deadline=None, amount=None, order_id=None, urgent=False):
    return {
        "kind": kind,
        "group": group,
        "code": code,
        "subject": subject,
        "deadline": _iso(deadline),
        "amount": str(amount) if amount is not None else None,
        "order_id": str(order_id) if order_id else None,
        "link": LINKS[kind],
        "urgent": urgent,
    }


def _customer(order: RentalOrder) -> str:
    return (order.lessee_info or {}).get("name") or order.recipient_name or order.user.email


def _rent_items(now):
    items = []
    orders = (
        RentalOrder.objects.filter(status__in=(RentalOrder.RentalStatus.PENDING, RentalOrder.RentalStatus.PAID))
        .select_related("user")
        .annotate(plant_count=Sum("details__quantity"))
        .order_by("start_date")
    )
    for order in orders:
        if order.status == RentalOrder.RentalStatus.PENDING:
            survey = bool((order.lessee_info or {}).get("representative")) or (order.plant_count or 0) >= SURVEY_MIN_PLANTS
            items.append(
                _item(
                    "REVIEW_ORDER", GROUP_RENT, code=order.order_code, subject=_customer(order),
                    deadline=order.start_date, order_id=order.pk, urgent=survey,
                )
            )
        else:
            items.append(
                _item("ASSIGN_PLANTS", GROUP_RENT, code=order.order_code, subject=_customer(order),
                      deadline=order.start_date, order_id=order.pk)
            )
    for order in awaiting_redelivery().select_related("user").order_by("updated_at"):
        items.append(
            _item("REDELIVER", GROUP_RENT, code=order.order_code, subject=_customer(order),
                  deadline=order.start_date, order_id=order.pk, urgent=True)
        )
    shipments = (
        ShipPlants.objects.filter(
            ship_type__in=(ShipPlants.ShipType.DELIVERY, ShipPlants.ShipType.RETURN, ShipPlants.ShipType.REPLACEMENT),
            # Đã giao, chờ xác nhận là việc của khách (biên bản bàn giao/thu hồi/đổi cây), không phải của quản lý.
            status=ShipPlants.ShipStatus.PENDING,
        )
        .select_related("rental_contract")
        .order_by("scheduled_date")
    )
    for shipment in shipments:
        kind = "ASSIGN_SHIPMENT"
        group = GROUP_CLOSING if shipment.ship_type == ShipPlants.ShipType.RETURN else GROUP_RENT
        if shipment.ship_type == ShipPlants.ShipType.REPLACEMENT:
            group = GROUP_CARE
        items.append(
            _item(kind, group, code=shipment.ship_code, subject=shipment.get_ship_type_display(),
                  deadline=shipment.scheduled_date,
                  urgent=bool(shipment.scheduled_date and shipment.scheduled_date <= now + timedelta(days=1)))
        )
    return items


def _care_items(now, today):
    items = []
    horizon = timezone.make_aware(datetime.combine(today + timedelta(days=CARE_ASSIGN_HORIZON_DAYS), time.max))
    tasks = (
        MaintenanceTask.objects.filter(status=MaintenanceTask.TaskStatus.SCHEDULED)
        .filter(scheduled_date__lte=horizon)
        .select_related("rental_contract")
        .order_by("scheduled_date")
    )
    for task in tasks:
        overdue = timezone.localdate(task.scheduled_date) < today
        if overdue:
            items.append(
                _item("OVERDUE_CARE", GROUP_CARE, code=task.task_code, subject=task.rental_contract.contract_code,
                      deadline=task.scheduled_date, urgent=True)
            )
        elif task.staff_id is None:
            items.append(
                _item("ASSIGN_CARE", GROUP_CARE, code=task.task_code, subject=task.rental_contract.contract_code,
                      deadline=task.scheduled_date, urgent=timezone.localdate(task.scheduled_date) <= today)
            )
    for task in MaintenanceTask.objects.filter(customer_status=MaintenanceTask.CustomerStatus.DISPUTED).select_related(
        "rental_contract"
    ):
        items.append(
            _item("CARE_DISPUTED", GROUP_CARE, code=task.task_code, subject=task.rental_contract.contract_code,
                  deadline=task.customer_responded_at, urgent=True)
        )
    reports = PlantDamageReport.objects.select_related("contract", "asset")
    for report in reports.filter(status=PlantDamageReport.Status.PENDING_REVIEW).order_by("created_at"):
        items.append(
            _item("ASSESS_DAMAGE", GROUP_CARE, code=report.asset.asset_code, subject=report.contract.contract_code,
                  deadline=report.created_at, urgent=True)
        )
    for report in reports.filter(compensation_status=PlantDamageReport.CompensationStatus.DISPUTED):
        items.append(
            _item("COMPENSATION_COMPLAINT", GROUP_CARE, code=report.asset.asset_code,
                  subject=report.contract.contract_code, deadline=report.complained_at,
                  amount=report.compensation_amount, urgent=True)
        )
    return items


def _billing_items(today):
    items = []
    for extension in RentalExtension.objects.filter(status=RentalExtension.Status.PENDING).select_related("contract"):
        items.append(
            _item("REVIEW_EXTENSION", GROUP_BILLING, code=extension.contract.contract_code,
                  subject=f"{extension.months} tháng", deadline=extension.previous_end_date,
                  amount=extension.amount, urgent=extension.previous_end_date <= today + timedelta(days=3))
        )
    invoices = RentalInvoice.objects.filter(status=RentalInvoice.Status.ISSUED, due_date__lt=today).select_related(
        "contract"
    )
    for invoice in invoices.order_by("due_date"):
        items.append(
            _item("OVERDUE_INVOICE", GROUP_BILLING, code=invoice.invoice_code, subject=invoice.contract.contract_code,
                  deadline=invoice.due_date, amount=invoice.amount, urgent=(today - invoice.due_date).days >= 7)
        )
    return items


def _closing_items():
    items = []
    for record in RentalReturn.objects.filter(status=RentalReturn.Status.DISPUTED).select_related("contract"):
        items.append(
            _item("RETURN_DISPUTED", GROUP_CLOSING, code=record.contract.contract_code,
                  deadline=record.responded_at, urgent=True)
        )
    settlements = DepositSettlement.objects.filter(status=DepositSettlement.Status.REFUNDING).select_related(
        "contract", "refund"
    )
    for settlement in settlements.order_by("refund_due_date"):
        items.append(
            _item("REFUND_DEPOSIT", GROUP_CLOSING, code=settlement.contract.contract_code,
                  deadline=settlement.refund_due_date,
                  amount=settlement.refund.amount if settlement.refund_id else None,
                  urgent=bool(settlement.refund_due_date and settlement.refund_due_date <= timezone.localdate()))
        )
    return items


def admin_inbox() -> dict:
    now = timezone.now()
    today = timezone.localdate()
    items = [*_rent_items(now), *_care_items(now, today), *_billing_items(today), *_closing_items()]
    # Việc gấp lên đầu, rồi tới hạn gần nhất; việc không có hạn xếp cuối.
    items.sort(key=lambda item: (not item["urgent"], item["deadline"] is None, (item["deadline"] or "")[:10]))
    counts: dict[str, int] = {}
    for item in items:
        counts[item["group"]] = counts.get(item["group"], 0) + 1
    return {"items": items, "counts": counts, "total": len(items), "urgent": sum(item["urgent"] for item in items)}
