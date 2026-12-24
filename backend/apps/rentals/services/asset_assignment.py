"""Pick the plants that leave the warehouse for a paid rental, and book their delivery."""
from collections import defaultdict
from datetime import date, datetime

from django.db import transaction
from django.db.models import Exists, OuterRef
from django.utils import timezone

from apps.catalog.models import PlantAsset
from apps.rentals.constants.assignment import (
    ASSET_MISSING_ERROR,
    ASSET_NOT_USABLE_ERROR,
    ASSET_WRONG_LINE_ERROR,
    DELIVERY_DATE_LATE_ERROR,
    DELIVERY_DATE_PAST_ERROR,
    DELIVERY_STARTED_ERROR,
    NOT_PAID_ERROR,
    SLOT_START,
    WRONG_COUNT_ERROR,
    DeliverySlot,
)
from apps.rentals.constants.assignment import COD_NOTE
from apps.rentals.constants.delivery_failure import REDELIVERY_DATE_LATE_ERROR, REDELIVERY_FEE, REDELIVERY_NOTE
from apps.rentals.models import RentalOrder, RentalOrderAsset, ShipPlants
from apps.rentals.services.availability import RENTABLE_HEALTH
from apps.rentals.services.delivery_failure import latest_delivery_date, pays_redelivery_fee
from apps.rentals.services.first_payment import pending_cod
from config.exceptions import BusinessRuleError, ConflictError

RentalStatus = RentalOrder.RentalStatus
AssetStatus = PlantAsset.AssetStatus

# Vận đơn chưa rời kho thì còn đổi được cây và lịch giao.
EDITABLE_SHIPMENT = (ShipPlants.ShipStatus.PENDING, ShipPlants.ShipStatus.ASSIGNED)


def usable_assets():
    """BR-14: chỉ cây đang rảnh và khỏe mới được mang đi giao."""
    return PlantAsset.objects.filter(status=AssetStatus.AVAILABLE, health_condition__in=RENTABLE_HEALTH)


def delivery_shipment(order: RentalOrder) -> ShipPlants | None:
    contract = getattr(order, "contract", None)
    if contract is None:
        return None
    return (
        ShipPlants.objects.filter(rental_contract=contract, ship_type=ShipPlants.ShipType.DELIVERY)
        .exclude(status=ShipPlants.ShipStatus.CANCELLED)
        .select_related("staff__user")
        .first()
    )


def awaiting_redelivery():
    """Đơn đã gán cây nhưng không còn vận đơn giao nào: giao không thành hoặc khách không nhận, chờ hẹn lại."""
    active = ShipPlants.objects.filter(
        rental_contract__rental_order=OuterRef("pk"), ship_type=ShipPlants.ShipType.DELIVERY
    ).exclude(status=ShipPlants.ShipStatus.CANCELLED)
    return RentalOrder.objects.filter(status=RentalStatus.PREPARED).exclude(Exists(active))


def slot_of(scheduled: datetime | None) -> str:
    if scheduled is None:
        return ""
    local = timezone.localtime(scheduled).time()
    return DeliverySlot.AFTERNOON if local >= SLOT_START[DeliverySlot.AFTERNOON] else DeliverySlot.MORNING


def assignable_assets(order: RentalOrder) -> dict:
    """For each line: the plants already picked and the healthy free ones to choose from."""
    picked = defaultdict(list)
    for link in order.assets.select_related("asset"):
        picked[link.detail_id].append(link.asset)
    lines = list(order.details.select_related("plant_detail__plant"))
    free = defaultdict(list)
    for asset in usable_assets().filter(plant_detail__in=[line.plant_detail_id for line in lines]):
        free[asset.plant_detail_id].append(asset)
    return {line.pk: (line, picked[line.pk], free[line.plant_detail_id]) for line in lines}


def _line_name(line) -> str:
    variant = line.plant_detail
    return f"{variant.plant.name} ({variant.size})" if variant.size else variant.plant.name


@transaction.atomic
def assign_assets(order: RentalOrder, *, asset_ids: list, delivery_date: date, slot: str) -> ShipPlants:
    """Reserve the chosen plants and create, or move, the delivery of a paid order."""
    order = RentalOrder.objects.select_for_update(of=("self",)).select_related("contract").get(pk=order.pk)
    if order.status not in (RentalStatus.PAID, RentalStatus.PREPARED):
        raise ConflictError(NOT_PAID_ERROR)
    shipment = delivery_shipment(order)
    if shipment and shipment.status not in EDITABLE_SHIPMENT:
        raise ConflictError(DELIVERY_STARTED_ERROR)
    if delivery_date < timezone.localdate():
        raise BusinessRuleError(DELIVERY_DATE_PAST_ERROR)
    latest = latest_delivery_date(order)
    if delivery_date > latest:
        if latest == order.start_date:
            raise BusinessRuleError(DELIVERY_DATE_LATE_ERROR)
        raise BusinessRuleError(REDELIVERY_DATE_LATE_ERROR.format(date=latest.strftime("%d/%m/%Y")))

    lines = {line.plant_detail_id: line for line in order.details.select_related("plant_detail__plant")}
    current = {link.asset_id: link for link in order.assets.all()}
    # Khóa cây theo thứ tự để hai admin gán cùng lúc không lấy trùng một cây.
    chosen = list(PlantAsset.objects.select_for_update().filter(pk__in=set(asset_ids)).order_by("pk"))
    if len(chosen) != len(set(asset_ids)):
        raise BusinessRuleError(ASSET_MISSING_ERROR)

    per_line = defaultdict(list)
    for asset in chosen:
        line = lines.get(asset.plant_detail_id)
        if line is None:
            raise BusinessRuleError(ASSET_WRONG_LINE_ERROR.format(code=asset.asset_code))
        usable = asset.health_condition in RENTABLE_HEALTH and (
            asset.status == AssetStatus.AVAILABLE
            or (asset.pk in current and asset.status == AssetStatus.RESERVED)
        )
        if not usable:
            raise ConflictError(ASSET_NOT_USABLE_ERROR.format(code=asset.asset_code))
        per_line[line.pk].append(asset)
    for line in lines.values():
        picked = len(per_line[line.pk])
        if picked != line.quantity:
            raise BusinessRuleError(
                WRONG_COUNT_ERROR.format(name=_line_name(line), quantity=line.quantity, picked=picked)
            )

    # Cây bị bỏ ra (ví dụ không đạt khi kiểm tra) trả lại kho.
    dropped = [asset_id for asset_id in current if asset_id not in {asset.pk for asset in chosen}]
    PlantAsset.objects.filter(pk__in=dropped, status=AssetStatus.RESERVED).update(
        status=AssetStatus.AVAILABLE, updated_at=timezone.now()
    )
    order.assets.filter(asset_id__in=dropped).delete()
    by_plant = {line.pk: line for line in lines.values()}
    RentalOrderAsset.objects.bulk_create(
        RentalOrderAsset(rental_order=order, detail=by_plant[line_id], asset=asset)
        for line_id, assets in per_line.items()
        for asset in assets
        if asset.pk not in current
    )
    PlantAsset.objects.filter(pk__in=[asset.pk for asset in chosen]).update(
        status=AssetStatus.RESERVED, updated_at=timezone.now()
    )

    scheduled = timezone.make_aware(
        datetime.combine(delivery_date, SLOT_START[slot]), timezone.get_current_timezone()
    )
    if shipment is None:
        shipment = ShipPlants.objects.create(
            rental_contract=order.contract,
            ship_type=ShipPlants.ShipType.DELIVERY,
            scheduled_date=scheduled,
            delivery_address=order.delivery_address,
            recipient_name=order.recipient_name,
            recipient_phone=order.recipient_phone,
            notes=f"Giao cây thuê theo hợp đồng {order.contract.contract_code}",
        )
        cod = pending_cod(order.contract)
        if cod is not None:
            # Khách chọn trả tiền mặt khi nhận cây: thu luôn lần trả đầu lúc bàn giao.
            shipment.cod_amount = cod.amount
            shipment.notes = f"{shipment.notes}. {COD_NOTE.format(amount=f'{cod.amount:,.0f}'.replace(',', '.'))}"
        if pays_redelivery_fee(order):
            # BR-25: lần hẹn lại thứ 2 thu phí khi bàn giao.
            shipment.cod_amount += REDELIVERY_FEE
            redelivery = REDELIVERY_NOTE.format(count=order.failed_deliveries, fee=REDELIVERY_FEE)
            shipment.notes = f"{shipment.notes}. {redelivery}" if cod is not None else redelivery
        if cod is not None or pays_redelivery_fee(order):
            shipment.save(update_fields=["cod_amount", "notes", "updated_at"])
    elif shipment.scheduled_date != scheduled:
        shipment.scheduled_date = scheduled
        shipment.save(update_fields=["scheduled_date", "updated_at"])

    if order.status != RentalStatus.PREPARED:
        order.status = RentalStatus.PREPARED
        order.save(update_fields=["status", "updated_at"])

    # Đổi ngày thì chọn lại người giao rảnh vào ngày mới.
    transaction.on_commit(lambda: _assign_shipper(shipment.pk))
    return shipment


def _assign_shipper(shipment_id) -> None:
    from apps.rentals.services.task_assignment import auto_assign_shipment

    with transaction.atomic():
        auto_assign_shipment(shipment_id, force=True)
