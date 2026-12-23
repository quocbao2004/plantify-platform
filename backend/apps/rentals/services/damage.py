"""Damaged plants (6b, mục 4.6): the manager judges each one, replaces it when needed, and bills the customer
when it is their fault; the customer may complain within 3 days."""
from datetime import date, datetime, time, timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.catalog.models import PlantAsset
from apps.rentals.constants.damage import (
    ASSESSMENT_REQUIRED_ERROR,
    REJECT_REASON_REQUIRED_ERROR,
    REJECTED_NOTE,
    COMPENSATION_RATE,
    COMPLAINT_CLOSED_ERROR,
    COMPLAINT_DAYS,
    COMPLAINT_REQUIRED_ERROR,
    NO_COMPLAINT_ERROR,
    NOT_REPLACEMENT_SHIPMENT_ERROR,
    PHOTO_REQUIRED_ERROR,
    REPLACE_SEVERITIES,
    REPLACE_WITHIN_WORKDAYS,
    REPLACEMENT_DATE_ERROR,
    REPLACEMENT_INVALID_ERROR,
    REPLACEMENT_NOT_NEEDED_ERROR,
    RETURN_NO_REPLACEMENT_ERROR,
    REPLACEMENT_NOT_READY_ERROR,
    REPLACEMENT_NOTES,
    REPLACEMENT_REQUIRED_ERROR,
    REPORT_NOT_PENDING_ERROR,
    WAREHOUSE_LOCATION,
)
from apps.rentals.constants.handover import ACTIVATED_LOCATION
from apps.rentals.models import MaintenanceTask, PlantDamageReport, RentalOrderAsset, ShipPlants
from apps.rentals.services.care_scheduler import DEFAULT_CARE_HOUR
from apps.rentals.services.task_assignment import auto_assign_shipment
from config.exceptions import BusinessRuleError, ConflictError

Status = PlantDamageReport.Status
Compensation = PlantDamageReport.CompensationStatus
HEALTHY = (PlantAsset.HealthCondition.EXCELLENT, PlantAsset.HealthCondition.FAIR)
REPLACEMENT_READY = (ShipPlants.ShipStatus.SHIPPING,)


def add_workdays(start: date, days: int) -> date:
    """Mon-Sat are working days, as for the care visits."""
    current = start
    while days > 0:
        current += timedelta(days=1)
        if current.weekday() != 6:
            days -= 1
    return current


def is_rental_replacement(shipment: ShipPlants) -> bool:
    return shipment.ship_type == ShipPlants.ShipType.REPLACEMENT and shipment.rental_contract_id is not None


def open_reports_for_visit(task: MaintenanceTask) -> list[PlantDamageReport]:
    """Every plant rated damaged on a finished visit gets a report, unless one is already open."""
    created = []
    for item in task.items.select_related("asset").filter(health_status=MaintenanceTask.HealthStatus.DAMAGED):
        already_open = PlantDamageReport.objects.filter(
            contract=task.rental_contract, asset=item.asset
        ).exclude(status=Status.RESOLVED)
        if already_open.exists():
            continue
        created.append(
            PlantDamageReport.objects.create(
                contract=task.rental_contract,
                asset=item.asset,
                source_task=task,
                evidence_photo=item.photo,
                staff_notes=item.notes,
                # Nhân viên đã đánh giá tại chỗ; quản lý chỉ còn xếp cây thay và ngày giao.
                cause=item.damage_cause,
                severity=item.damage_severity,
                # Ghi giá bán ngay khi lập để quản lý thấy trước tiền bồi thường lúc đánh giá.
                reference_price=_sale_price(task.rental_contract.rental_order_id, item.asset_id),
            )
        )
    return created


def _sale_price(order_id, asset_id) -> Decimal:
    link = RentalOrderAsset.objects.select_related("detail__plant_detail").get(rental_order=order_id, asset=asset_id)
    return link.detail.plant_detail.sale_price or Decimal("0")


def _link(report: PlantDamageReport) -> RentalOrderAsset:
    return RentalOrderAsset.objects.select_related("detail__plant_detail").get(
        rental_order=report.contract.rental_order_id, asset=report.asset_id
    )


def replacement_candidates(report: PlantDamageReport):
    """Free, healthy plants of the same variant as the damaged one."""
    return PlantAsset.objects.filter(
        plant_detail_id=_link(report).detail.plant_detail_id,
        status=PlantAsset.AssetStatus.AVAILABLE,
        health_condition__in=HEALTHY,
    ).order_by("asset_code")


def _book_replacement(report, *, asset_id, delivery_date: date) -> ShipPlants:
    today = timezone.localdate()
    latest = add_workdays(today, REPLACE_WITHIN_WORKDAYS)
    if not delivery_date or delivery_date < today or delivery_date > latest or delivery_date.weekday() == 6:
        raise BusinessRuleError(REPLACEMENT_DATE_ERROR.format(days=REPLACE_WITHIN_WORKDAYS))
    asset = replacement_candidates(report).select_for_update().filter(pk=asset_id).first()
    if asset is None:
        raise BusinessRuleError(REPLACEMENT_INVALID_ERROR)
    asset.status = PlantAsset.AssetStatus.RESERVED
    asset.save(update_fields=["status", "updated_at"])

    order = report.contract.rental_order
    shipment = ShipPlants.objects.create(
        rental_contract=report.contract,
        ship_type=ShipPlants.ShipType.REPLACEMENT,
        status=ShipPlants.ShipStatus.PENDING,
        scheduled_date=timezone.make_aware(
            datetime.combine(delivery_date, time(hour=DEFAULT_CARE_HOUR)), timezone.get_current_timezone()
        ),
        delivery_address=order.delivery_address,
        recipient_name=order.recipient_name,
        recipient_phone=order.recipient_phone,
        notes=REPLACEMENT_NOTES.format(old=report.asset.asset_code, new=asset.asset_code),
    )
    report.replacement_asset = asset
    report.replacement_shipment = shipment
    return shipment


@transaction.atomic
def assess_damage(
    report: PlantDamageReport,
    *,
    user,
    cause: str = "",
    severity: str = "",
    notes: str = "",
    approve: bool = True,
    replacement_asset=None,
    delivery_date: date | None = None,
) -> PlantDamageReport:
    """Quản lý duyệt thì đổi cây (cây hư nặng/chết); không duyệt thì không đổi, chỉ tính bồi thường nếu do khách."""
    report = PlantDamageReport.objects.select_for_update(of=("self",)).select_related("contract__rental_order", "asset").get(
        pk=report.pk
    )
    if report.status != Status.PENDING_REVIEW:
        raise ConflictError(REPORT_NOT_PENDING_ERROR)
    # Nguyên nhân / mức độ do nhân viên chăm sóc đánh giá tại chỗ; biên bản cũ hoặc lúc thu hồi thì quản lý chọn.
    cause = report.cause or cause
    severity = report.severity or severity
    if not cause or not severity:
        raise BusinessRuleError(ASSESSMENT_REQUIRED_ERROR)
    # Cây phát hiện hư lúc thu hồi: hợp đồng đã kết thúc nên chỉ tính bồi thường, không đổi cây.
    # Mục 4.6: chỉ hư do tự nhiên (nặng / chết) mới được đổi cây miễn phí; hư do khách thì khách bồi thường.
    needs_replacement = (
        approve
        and cause == PlantDamageReport.Cause.NATURAL
        and severity in REPLACE_SEVERITIES
        and not report.at_return
    )
    if not approve:
        if not notes.strip():
            raise BusinessRuleError(REJECT_REASON_REQUIRED_ERROR)
        replacement_asset = None
    if report.at_return and replacement_asset:
        raise BusinessRuleError(RETURN_NO_REPLACEMENT_ERROR)
    if needs_replacement and not (replacement_asset and delivery_date):
        raise BusinessRuleError(REPLACEMENT_REQUIRED_ERROR)
    if not needs_replacement and replacement_asset:
        raise BusinessRuleError(REPLACEMENT_NOT_NEEDED_ERROR)

    now = timezone.now()
    report.cause = cause
    report.severity = severity
    report.assessment_notes = (REJECTED_NOTE.format(reason=notes.strip()) if not approve else notes.strip())
    report.assessed_by = user
    report.assessed_at = now
    if not report.reference_price:
        report.reference_price = _sale_price(report.contract.rental_order_id, report.asset_id)
    if cause == PlantDamageReport.Cause.CUSTOMER:
        report.compensation_amount = (report.reference_price * COMPENSATION_RATE[severity]).quantize(
            Decimal("1"), rounding=ROUND_HALF_UP
        )
        report.compensation_status = Compensation.PENDING
        report.complaint_deadline = now + timedelta(days=COMPLAINT_DAYS)

    shipment = None
    if needs_replacement:
        shipment = _book_replacement(report, asset_id=replacement_asset, delivery_date=delivery_date)
        report.status = Status.REPLACING
    else:
        report.status = Status.RESOLVED
    if report.at_return and severity == PlantDamageReport.Severity.LOST:
        PlantAsset.objects.filter(pk=report.asset_id).update(
            status=PlantAsset.AssetStatus.RETIRED, updated_at=now
        )
    report.save()
    if shipment is not None:
        auto_assign_shipment(shipment.pk)
    return report


@transaction.atomic
def complete_replacement(shipment: ShipPlants, *, photo: str, notes: str = "") -> PlantDamageReport:
    """The new plant is in place: it joins the rental and the damaged one goes back (or is written off)."""
    shipment = ShipPlants.objects.select_for_update().get(pk=shipment.pk)
    if not is_rental_replacement(shipment):
        raise ConflictError(NOT_REPLACEMENT_SHIPMENT_ERROR)
    if shipment.status not in REPLACEMENT_READY:
        raise ConflictError(REPLACEMENT_NOT_READY_ERROR)
    photo = (photo or "").strip()
    if not photo:
        raise BusinessRuleError(PHOTO_REQUIRED_ERROR)
    report = PlantDamageReport.objects.select_for_update(of=("self",)).select_related(
        "contract__rental_order", "asset", "replacement_asset"
    ).get(replacement_shipment=shipment)

    now = timezone.now()
    order = report.contract.rental_order
    RentalOrderAsset.objects.filter(rental_order=order, asset=report.asset).update(
        asset=report.replacement_asset, updated_at=now
    )
    old = report.asset
    if report.severity == PlantDamageReport.Severity.LOST:
        old.status = PlantAsset.AssetStatus.RETIRED
    else:
        old.status = PlantAsset.AssetStatus.MAINTENANCE
    old.health_condition = PlantAsset.HealthCondition.DAMAGED
    old.current_location = WAREHOUSE_LOCATION
    old.save(update_fields=["status", "health_condition", "current_location", "updated_at"])

    new = report.replacement_asset
    new.status = PlantAsset.AssetStatus.RENTED
    new.current_location = ACTIVATED_LOCATION.format(address=order.delivery_address)[:255]
    new.save(update_fields=["status", "current_location", "updated_at"])

    shipment.status = ShipPlants.ShipStatus.DELIVERED
    shipment.delivered_date = now
    shipment.confirmed_date = now
    shipment.proof_image = photo
    shipment.shipper_notes = notes.strip()
    shipment.save(
        update_fields=["status", "delivered_date", "confirmed_date", "proof_image", "shipper_notes", "updated_at"]
    )
    report.status = Status.RESOLVED
    report.replaced_at = now
    report.save(update_fields=["status", "replaced_at", "updated_at"])
    return report


@transaction.atomic
def complain(report: PlantDamageReport, *, text: str) -> PlantDamageReport:
    """BR-19: the customer may contest the bill within 3 days."""
    text = text.strip()
    if not text:
        raise BusinessRuleError(COMPLAINT_REQUIRED_ERROR)
    report = PlantDamageReport.objects.select_for_update().get(pk=report.pk)
    now = timezone.now()
    if report.compensation_status != Compensation.PENDING or not report.complaint_deadline or now > report.complaint_deadline:
        raise ConflictError(COMPLAINT_CLOSED_ERROR)
    report.compensation_status = Compensation.DISPUTED
    report.complaint = text
    report.complained_at = now
    report.save(update_fields=["compensation_status", "complaint", "complained_at", "updated_at"])
    return report


@transaction.atomic
def resolve_complaint(report: PlantDamageReport, *, waive: bool, response: str = "") -> PlantDamageReport:
    """The manager answers: waive the bill, or keep it to be taken from the deposit."""
    report = PlantDamageReport.objects.select_for_update().get(pk=report.pk)
    if report.compensation_status != Compensation.DISPUTED:
        raise ConflictError(NO_COMPLAINT_ERROR)
    report.compensation_status = Compensation.WAIVED if waive else Compensation.ACCEPTED
    report.complaint_response = response.strip()
    report.complaint_resolved_at = timezone.now()
    report.save(update_fields=["compensation_status", "complaint_response", "complaint_resolved_at", "updated_at"])
    return report


def settle_unchallenged_compensations(now=None) -> int:
    """Bills not contested within 3 days are final and wait for the deposit settlement."""
    now = now or timezone.now()
    return PlantDamageReport.objects.filter(
        compensation_status=Compensation.PENDING, complaint_deadline__lt=now
    ).update(compensation_status=Compensation.ACCEPTED, updated_at=now)


def owed_compensation(contract) -> Decimal:
    """What the deposit settlement will deduct for damage caused by the customer."""
    total = contract.damage_reports.filter(compensation_status=Compensation.ACCEPTED).aggregate(
        total=Sum("compensation_amount")
    )["total"]
    return total or Decimal("0")
