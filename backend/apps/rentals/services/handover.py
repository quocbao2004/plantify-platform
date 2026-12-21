"""Hand plants over at the customer's place; the customer confirms or refuses on the web."""
from django.db import transaction
from django.utils import timezone

from apps.catalog.models import PlantAsset
from apps.rentals.constants.handover import (
    ACTIVATED_LOCATION,
    HANDOVER_NOT_READY_ERROR,
    NO_PENDING_HANDOVER_ERROR,
    NOT_RENTAL_DELIVERY_ERROR,
    PHOTO_MISSING_ERROR,
    REJECT_REASON_REQUIRED_ERROR,
)
from apps.rentals.models import RentalHandover, RentalOrder, ShipPlants
from apps.rentals.services.care_scheduler import generate_maintenance_schedule
from apps.rentals.services.first_payment import collect_cod
from config.exceptions import BusinessRuleError, ConflictError

RentalStatus = RentalOrder.RentalStatus
ShipStatus = ShipPlants.ShipStatus

# Nhân viên phải bấm "Bắt đầu giao" trước khi bàn giao hoặc báo giao không thành.
HANDOVER_SHIPMENT = (ShipStatus.SHIPPING,)


def is_rental_delivery(shipment: ShipPlants) -> bool:
    return shipment.ship_type == ShipPlants.ShipType.DELIVERY and shipment.rental_contract_id is not None


def pending_handover(order: RentalOrder) -> RentalHandover | None:
    return order.handovers.filter(status=RentalHandover.Status.PENDING).first()


def _lock(shipment_id) -> tuple[ShipPlants, RentalOrder]:
    # Cùng thứ tự khóa với lúc gán cây: đơn thuê trước, vận đơn sau.
    shipment = ShipPlants.objects.select_related("rental_contract").get(pk=shipment_id)
    if not is_rental_delivery(shipment):
        raise ConflictError(NOT_RENTAL_DELIVERY_ERROR)
    order = RentalOrder.objects.select_for_update().get(pk=shipment.rental_contract.rental_order_id)
    shipment = ShipPlants.objects.select_for_update().get(pk=shipment_id)
    return shipment, order


@transaction.atomic
def create_handover(
    shipment: ShipPlants, *, user, photos: dict[str, str] | None = None, photo: str = "", notes: str = ""
) -> RentalHandover:
    """The delivery staff photographs the plants at their place; the order then waits for the customer.

    Một ảnh chung (`photo`) cho mọi cây; ảnh riêng từng cây trong `photos` (nếu có) được ưu tiên.
    """
    photos = photos or {}
    shipment, order = _lock(shipment.pk)
    if shipment.status not in HANDOVER_SHIPMENT or order.status != RentalStatus.PREPARED:
        raise ConflictError(HANDOVER_NOT_READY_ERROR)

    items = []
    for link in order.assets.select_related("asset", "detail__plant_detail__plant"):
        picture = (photos.get(str(link.asset_id)) or photo or "").strip()
        if not picture:
            raise BusinessRuleError(PHOTO_MISSING_ERROR.format(code=link.asset.asset_code))
        variant = link.detail.plant_detail
        items.append({
            "asset": str(link.asset_id),
            "asset_code": link.asset.asset_code,
            "plant_name": variant.plant.name,
            "size": variant.size,
            "health": link.asset.get_health_condition_display(),
            "photo": picture,
        })

    handover = RentalHandover.objects.create(
        rental_order=order, shipment=shipment, created_by=user, items=items, notes=notes.strip()
    )
    shipment.status = ShipStatus.DELIVERED_PENDING_CONFIRM
    shipment.delivered_date = timezone.now()
    shipment.proof_image = items[0]["photo"] if items else ""
    shipment.shipper_notes = notes.strip()
    # Phí giao lại (nếu có) thu ngay lúc bàn giao.
    shipment.cod_collected = shipment.cod_amount
    shipment.save(
        update_fields=["status", "delivered_date", "proof_image", "shipper_notes", "cod_collected", "updated_at"]
    )
    order.status = RentalStatus.HANDOVER
    order.save(update_fields=["status", "updated_at"])
    # Khách chọn COD: tiền lần đầu nằm trong khoản thu hộ vừa thu.
    collect_cod(order.contract)
    return handover


def _respond(order: RentalOrder) -> tuple[RentalOrder, RentalHandover, ShipPlants]:
    order = RentalOrder.objects.select_for_update().get(pk=order.pk)
    handover = pending_handover(order) if order.status == RentalStatus.HANDOVER else None
    if handover is None:
        raise ConflictError(NO_PENDING_HANDOVER_ERROR)
    shipment = ShipPlants.objects.select_for_update().get(pk=handover.shipment_id)
    return order, handover, shipment


@transaction.atomic
def confirm_handover(order: RentalOrder, *, ip_address: str | None, user_agent: str) -> RentalOrder:
    """The customer signs the handover: the rental starts and the care visits are booked."""
    order, handover, shipment = _respond(order)
    now = timezone.now()
    handover.status = RentalHandover.Status.CONFIRMED
    handover.responded_at = now
    handover.ip_address = ip_address
    handover.user_agent = user_agent[:500]
    handover.save(update_fields=["status", "responded_at", "ip_address", "user_agent", "updated_at"])

    shipment.status = ShipStatus.DELIVERED
    shipment.confirmed_date = now
    shipment.save(update_fields=["status", "confirmed_date", "updated_at"])
    PlantAsset.objects.filter(pk__in=order.assets.values("asset_id")).update(
        status=PlantAsset.AssetStatus.RENTED,
        current_location=ACTIVATED_LOCATION.format(address=order.delivery_address)[:255],
        updated_at=now,
    )
    order.status = RentalStatus.ACTIVE
    order.save(update_fields=["status", "updated_at"])

    contract = order.contract
    # Giao trễ hơn ngày bắt đầu thì lịch chăm sóc tính từ hôm nhận cây.
    generate_maintenance_schedule(contract, from_date=max(contract.start_date, timezone.localdate()))
    # Trả theo tháng: lập lịch hóa đơn kỳ 2 trở đi (BR-12).
    from apps.rentals.services.invoices import ensure_invoice_schedule

    ensure_invoice_schedule(contract)
    return order


@transaction.atomic
def reject_handover(order: RentalOrder, *, reason: str) -> RentalOrder:
    """The customer refuses the plants' condition: they go back and the shop delivers again."""
    reason = reason.strip()
    if not reason:
        raise BusinessRuleError(REJECT_REASON_REQUIRED_ERROR)
    order, handover, shipment = _respond(order)
    handover.status = RentalHandover.Status.REJECTED
    handover.responded_at = timezone.now()
    handover.reject_reason = reason
    handover.save(update_fields=["status", "responded_at", "reject_reason", "updated_at"])
    shipment.status = ShipStatus.CANCELLED
    shipment.admin_notes = f"Khách không đồng ý bàn giao: {reason}"
    shipment.save(update_fields=["status", "admin_notes", "updated_at"])
    # Cây vẫn giữ cho đơn; kho đổi cây nếu cần rồi hẹn giao lại.
    order.status = RentalStatus.PREPARED
    order.save(update_fields=["status", "updated_at"])
    return order
