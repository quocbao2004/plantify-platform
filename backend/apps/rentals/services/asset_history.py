"""Lịch sử một cây vật lý: nhập kho, các lần cho thuê, bàn giao, chăm sóc, hư hỏng, đổi cây, thu hồi."""

from datetime import datetime, time

from django.utils import timezone

from apps.catalog.models import PlantAsset
from apps.rentals.models import (
    MaintenanceTaskItem,
    PlantDamageReport,
    RentalContract,
    RentalHandover,
    RentalOrder,
    RentalReturn,
)

CREATED = "CREATED"
RENTED = "RENTED"
HANDOVER = "HANDOVER"
CARE = "CARE"
DAMAGE = "DAMAGE"
REPLACED_OUT = "REPLACED_OUT"
REPLACED_IN = "REPLACED_IN"
RETURNED = "RETURNED"

TITLES = {
    CREATED: "Nhập kho",
    RENTED: "Cho thuê",
    HANDOVER: "Bàn giao cho khách",
    CARE: "Chăm sóc định kỳ",
    DAMAGE: "Biên bản hư hỏng",
    REPLACED_OUT: "Đổi ra khỏi hợp đồng",
    REPLACED_IN: "Đổi vào hợp đồng",
    RETURNED: "Thu hồi về kho",
}


def _at_start(day) -> datetime:
    return timezone.make_aware(datetime.combine(day, time.min))


def _event(kind, at, *, detail="", photo="", contract=None, **extra) -> dict:
    return {
        "kind": kind,
        "title": TITLES[kind],
        "at": at,
        "detail": detail,
        "photo": photo or "",
        "contract_code": contract.contract_code if contract else "",
        **extra,
    }


def _orders_of(asset: PlantAsset) -> list[RentalOrder]:
    """Mọi đơn thuê từng giữ cây này, kể cả đơn đã đổi cây này ra (liên kết đã chuyển sang cây mới)."""
    ids = set(asset.rental_assignments.values_list("rental_order_id", flat=True))
    ids |= set(
        PlantDamageReport.objects.filter(asset=asset).values_list("contract__rental_order_id", flat=True)
    )
    ids |= set(
        PlantDamageReport.objects.filter(replacement_asset=asset).values_list("contract__rental_order_id", flat=True)
    )
    return list(RentalOrder.objects.filter(pk__in=ids).select_related("contract"))


def _contract(order: RentalOrder) -> RentalContract | None:
    try:
        return order.contract
    except RentalContract.DoesNotExist:
        return None


def _rentals(asset: PlantAsset, orders: list[RentalOrder]) -> list[dict]:
    events = []
    asset_id = str(asset.pk)
    # Cây đổi vào giữa kỳ thì bắt đầu ở hợp đồng từ lúc đổi, không phải từ ngày hợp đồng bắt đầu.
    swapped_in = dict(
        PlantDamageReport.objects.filter(replacement_asset=asset, replaced_at__isnull=False).values_list(
            "contract__rental_order_id", "replaced_at"
        )
    )
    for order in orders:
        contract = _contract(order)
        start = contract.start_date if contract else order.start_date
        end = contract.end_date if contract else order.end_date
        events.append(
            _event(
                RENTED,
                swapped_in.get(order.pk) or _at_start(start),
                contract=contract,
                detail=f"{order.recipient_name} · {start:%d/%m/%Y} – {end:%d/%m/%Y}",
                status=contract.get_status_display() if contract else order.get_status_display(),
            )
        )
        for handover in RentalHandover.objects.filter(
            rental_order=order, status=RentalHandover.Status.CONFIRMED
        ):
            item = next((i for i in handover.items if i.get("asset") == asset_id), None)
            if item:
                events.append(
                    _event(
                        HANDOVER,
                        handover.responded_at or handover.created_at,
                        contract=contract,
                        detail=item.get("health", ""),
                        photo=item.get("photo", ""),
                    )
                )
        if contract:
            for record in RentalReturn.objects.filter(contract=contract):
                item = next((i for i in record.items if i.get("asset") == asset_id), None)
                if item:
                    note = item.get("notes") or ""
                    events.append(
                        _event(
                            RETURNED,
                            record.created_at,
                            contract=contract,
                            detail=" · ".join(filter(None, [item.get("condition_display", ""), note])),
                            photo=item.get("photo", ""),
                        )
                    )
    return events


def _care(asset: PlantAsset) -> list[dict]:
    items = MaintenanceTaskItem.objects.filter(asset=asset).select_related(
        "task__rental_contract", "task__staff__user"
    )
    events = []
    for item in items:
        staff = item.task.staff.user.full_name if item.task.staff else ""
        events.append(
            _event(
                CARE,
                item.created_at,
                contract=item.task.rental_contract,
                detail=" · ".join(filter(None, [item.get_health_status_display(), item.notes, staff])),
                photo=item.photo,
            )
        )
    return events


def _damage(asset: PlantAsset) -> list[dict]:
    events = []
    reports = PlantDamageReport.objects.filter(asset=asset).select_related("contract", "replacement_asset")
    for report in reports:
        verdict = " · ".join(
            filter(None, [report.get_cause_display(), report.get_severity_display(), report.get_status_display()])
        )
        events.append(
            _event(
                DAMAGE,
                report.created_at,
                contract=report.contract,
                detail=" · ".join(filter(None, [report.staff_notes, verdict])),
                photo=report.evidence_photo,
                at_return=report.at_return,
            )
        )
        if report.replaced_at and report.replacement_asset:
            events.append(
                _event(
                    REPLACED_OUT,
                    report.replaced_at,
                    contract=report.contract,
                    detail=f"Thay bằng {report.replacement_asset.asset_code}",
                )
            )
    for report in PlantDamageReport.objects.filter(replacement_asset=asset, replaced_at__isnull=False).select_related(
        "contract", "asset"
    ):
        events.append(
            _event(REPLACED_IN, report.replaced_at, contract=report.contract, detail=f"Thay cho {report.asset.asset_code}")
        )
    return events


def asset_history(asset: PlantAsset) -> list[dict]:
    """Các sự kiện của cây, mới nhất trước."""
    events = [_event(CREATED, asset.created_at, detail=asset.plant_detail.sku)]
    events += _rentals(asset, _orders_of(asset))
    events += _care(asset)
    events += _damage(asset)
    return sorted(events, key=lambda event: event["at"], reverse=True)
