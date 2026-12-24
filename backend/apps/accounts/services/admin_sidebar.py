"""Số việc đang chờ quản lý xử lý, hiện cạnh từng mục trên sidebar admin."""

from datetime import timedelta

from django.db.models import Q
from django.utils import timezone

from apps.orders.models import PurchaseOrder, ReturnRequest
from apps.rentals.services.admin_inbox import CARE_ASSIGN_HORIZON_DAYS, admin_inbox
from apps.rentals.services.asset_assignment import awaiting_redelivery
from apps.rentals.models import (
    DepositSettlement,
    MaintenanceTask,
    PlantDamageReport,
    RentalContract,
    RentalExtension,
    RentalInvoice,
    RentalOrder,
    RentalReturn,
    ShipPlants,
)


def _closings_needing_admin() -> int:
    """Hợp đồng đang quyết toán mà bước tiếp theo là của quản lý."""
    returns = RentalReturn.Status
    settling = RentalContract.objects.filter(status=RentalContract.ContractStatus.SETTLING)
    return (
        settling.filter(
            Q(returns__status=returns.DISPUTED)
            | Q(settlement__isnull=True, returns__status__in=[returns.CONFIRMED, returns.RESOLVED])
            # Khách mua lại hết cây: không có biên bản thu hồi, chờ quyết toán ngay.
            | Q(settlement__isnull=True, returns__isnull=True)
            | Q(settlement__status=DepositSettlement.Status.REFUNDING)
        )
        .distinct()
        .count()
    )


def get_admin_sidebar_counts() -> dict[str, int]:
    damage = PlantDamageReport.objects.filter(
        Q(status=PlantDamageReport.Status.PENDING_REVIEW)
        | Q(compensation_status=PlantDamageReport.CompensationStatus.DISPUTED)
    )
    return {
        # Tổng việc đang chờ ở mọi chặng thuê (trang Việc cần xử lý).
        "inbox": admin_inbox()["total"],
        "orders": PurchaseOrder.objects.filter(status=PurchaseOrder.OrderStatus.PENDING).count(),
        "returns": ReturnRequest.objects.filter(
            Q(status=ReturnRequest.ReturnStatus.PENDING)
            # Đơn đã hủy nhưng chưa trả lại tiền cho khách.
            | Q(status=ReturnRequest.ReturnStatus.APPROVED, request_type=ReturnRequest.ReturnType.CANCEL_ORDER)
        ).count(),
        # Chuyến của đơn thuê đã giao thì chờ khách xác nhận biên bản, quản lý không phải làm gì.
        "shipping": ShipPlants.objects.filter(
            Q(status=ShipPlants.ShipStatus.PENDING)
            | Q(status=ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM, ship_type=ShipPlants.ShipType.PURCHASE)
        ).count(),
        # Đơn chờ duyệt và đơn giao không thành đang chờ hẹn lại.
        "rentals": RentalOrder.objects.filter(status=RentalOrder.RentalStatus.PENDING).count()
        + awaiting_redelivery().count(),
        # Lượt chưa có người trong 7 ngày tới; lượt xa hơn được hệ thống tự phân công khi tới gần.
        "maintenance": MaintenanceTask.objects.filter(
            status=MaintenanceTask.TaskStatus.SCHEDULED,
            staff__isnull=True,
            scheduled_date__lte=timezone.now() + timedelta(days=CARE_ASSIGN_HORIZON_DAYS),
        ).count(),
        "damage": damage.count(),
        "extensions": RentalExtension.objects.filter(status=RentalExtension.Status.PENDING).count(),
        "closings": _closings_needing_admin(),
        "invoices": RentalInvoice.objects.filter(
            status=RentalInvoice.Status.ISSUED, due_date__lt=timezone.localdate()
        ).count(),
    }
