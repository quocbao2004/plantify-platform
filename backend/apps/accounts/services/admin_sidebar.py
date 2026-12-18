"""Số việc đang chờ quản lý xử lý, hiện cạnh từng mục trên sidebar admin."""

from django.db.models import Q
from django.utils import timezone

from apps.orders.models import PurchaseOrder, ReturnRequest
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
        "orders": PurchaseOrder.objects.filter(status=PurchaseOrder.OrderStatus.PENDING).count(),
        "returns": ReturnRequest.objects.filter(status=ReturnRequest.ReturnStatus.PENDING).count(),
        "shipping": ShipPlants.objects.filter(
            status__in=[ShipPlants.ShipStatus.PENDING, ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM]
        ).count(),
        "rentals": RentalOrder.objects.filter(status=RentalOrder.RentalStatus.PENDING).count(),
        "maintenance": MaintenanceTask.objects.filter(
            status=MaintenanceTask.TaskStatus.SCHEDULED, staff__isnull=True
        ).count(),
        "damage": damage.count(),
        "extensions": RentalExtension.objects.filter(status=RentalExtension.Status.PENDING).count(),
        "closings": _closings_needing_admin(),
        "invoices": RentalInvoice.objects.filter(
            status=RentalInvoice.Status.ISSUED, due_date__lt=timezone.localdate()
        ).count(),
    }
