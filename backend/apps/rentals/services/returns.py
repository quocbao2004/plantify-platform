"""Bước 7-8: thu hồi cây khi hết hạn, khách xác nhận biên bản, rồi quyết toán cọc và đóng hợp đồng."""
import logging
import secrets
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from apps.catalog.models import PlantAsset
from apps.payments.models import Refund, Transaction
from apps.payments.providers.vnpay import vnpay_enabled
from apps.payments.services.vnpay_refund import VNPayRefundUnavailable, request_vnpay_refund
from apps.rentals.services.invoices import rent_owed as invoice_rent_owed
from apps.rentals.constants.payments import VNPAY_UNAVAILABLE_ERROR
from apps.rentals.constants.returns import (
    REFUND_ACCOUNT_LOCKED_ERROR,
    REFUND_ACCOUNT_NUMBER_ERROR,
    BLOCK_COMPENSATION_OPEN,
    BLOCK_DAMAGE_REVIEW,
    BLOCK_NO_RETURN,
    BLOCK_RETURN_DISPUTED,
    BLOCK_RETURN_PENDING,
    DISPUTE_REQUIRED_ERROR,
    NO_DEPOSIT_PAYMENT_ERROR,
    NO_DISPUTE_ERROR,
    NO_PENDING_RETURN_ERROR,
    NOT_AWAITING_PAYMENT_ERROR,
    NOT_REFUNDING_ERROR,
    NOT_RENTAL_RETURN_ERROR,
    RECALL_LOCATION,
    RECALL_NOT_READY_ERROR,
    RECALL_PHOTO_ERROR,
    RECALL_PLANTS_ERROR,
    RECALL_TOO_EARLY_ERROR,
    RECEIPT_REQUIRED_ERROR,
    REFUND_REASON,
    REFUND_WITHIN_WORKDAYS,
    REPLACEMENT_CANCELLED_NOTE,
    RESPONSE_REQUIRED_ERROR,
    RETURN_CONFIRM_HOURS,
    SETTLEMENT_EXISTS_ERROR,
    SETTLEMENT_NOT_READY_ERROR,
    SHORTFALL_PAYMENT_DAYS,
    VNPAY_REFUND_FAILED_ERROR,
    VNPAY_REFUND_MESSAGES,
    VNPAY_REFUND_UNREACHABLE_ERROR,
)
from apps.rentals.models import (
    DepositSettlement,
    PlantDamageReport,
    RentalBuyout,
    RentalContract,
    RentalExtension,
    RentalOrder,
    RentalReturn,
    ShipPlants,
)
from apps.notifications.messages import (
    REFUND_ACCOUNT_NEEDED,
    REFUND_ACCOUNT_NEEDED_BODY,
    REFUND_ACCOUNT_UPDATED,
    SETTLEMENT_READY as SETTLEMENT_NOTICE,
)
from apps.notifications.services import notify, notify_admins
from apps.rentals.services.buyouts import all_bought_out, deposit_buyouts
from apps.rentals.services.care_scheduler import cancel_future_maintenance_tasks
from apps.rentals.services.damage import add_workdays, owed_compensation
from config.exceptions import BusinessRuleError, ConflictError

logger = logging.getLogger("plantify")

Condition = RentalReturn.Condition
ReturnStatus = RentalReturn.Status
SettlementStatus = DepositSettlement.Status
ReportStatus = PlantDamageReport.Status
Compensation = PlantDamageReport.CompensationStatus
AssetCondition = PlantAsset.HealthCondition

RECALL_SHIPMENT = (ShipPlants.ShipStatus.SHIPPING,)
SETTLED_RETURN = (ReturnStatus.CONFIRMED, ReturnStatus.RESOLVED)
# Cây hư hoặc mất lúc thu hồi cần quản lý đánh giá bồi thường.
REPORTED_CONDITIONS = (Condition.DAMAGED, Condition.MISSING)
HEALTH_AFTER_RECALL = {Condition.NEEDS_CARE: AssetCondition.NEEDS_CARE, Condition.DAMAGED: AssetCondition.DAMAGED}
REFUND_CODE_PREFIX = "HC"


def is_rental_return(shipment: ShipPlants) -> bool:
    return shipment.ship_type == ShipPlants.ShipType.RETURN and shipment.rental_contract_id is not None


def latest_return(contract: RentalContract) -> RentalReturn | None:
    return contract.returns.order_by("-created_at").first()


def _lock(shipment_id) -> tuple[ShipPlants, RentalOrder, RentalContract]:
    # Cùng thứ tự khóa với thanh toán: đơn thuê, hợp đồng, rồi vận đơn.
    shipment = ShipPlants.objects.select_related("rental_contract").get(pk=shipment_id)
    if not is_rental_return(shipment):
        raise ConflictError(NOT_RENTAL_RETURN_ERROR)
    order = RentalOrder.objects.select_for_update().get(pk=shipment.rental_contract.rental_order_id)
    contract = RentalContract.objects.select_for_update().get(pk=shipment.rental_contract_id)
    shipment = ShipPlants.objects.select_for_update().get(pk=shipment_id)
    return shipment, order, contract


def _recalled_asset(asset: PlantAsset, condition: str, contract_code: str, now) -> None:
    if condition == Condition.MISSING:
        asset.status = PlantAsset.AssetStatus.RETIRED
        asset.health_condition = AssetCondition.DAMAGED
    else:
        # Cây về kho phục hồi 3-7 ngày rồi mới cho thuê lại.
        asset.status = PlantAsset.AssetStatus.MAINTENANCE
        asset.current_location = RECALL_LOCATION.format(code=contract_code)[:255]
        if condition in HEALTH_AFTER_RECALL:
            asset.health_condition = HEALTH_AFTER_RECALL[condition]
        elif asset.health_condition not in (AssetCondition.EXCELLENT, AssetCondition.FAIR):
            asset.health_condition = AssetCondition.FAIR
    asset.last_inspected_at = now
    asset.save(update_fields=["status", "health_condition", "current_location", "last_inspected_at", "updated_at"])


def _stop_replacements(contract: RentalContract, now) -> None:
    """A swap booked before the plants come back is no longer needed."""
    for report in contract.damage_reports.select_for_update().filter(status=ReportStatus.REPLACING):
        shipment = report.replacement_shipment
        if shipment and shipment.status != ShipPlants.ShipStatus.DELIVERED:
            shipment.status = ShipPlants.ShipStatus.CANCELLED
            shipment.admin_notes = REPLACEMENT_CANCELLED_NOTE
            shipment.save(update_fields=["status", "admin_notes", "updated_at"])
        if report.replacement_asset_id:
            PlantAsset.objects.filter(
                pk=report.replacement_asset_id, status=PlantAsset.AssetStatus.RESERVED
            ).update(status=PlantAsset.AssetStatus.AVAILABLE, updated_at=now)
        report.status = ReportStatus.RESOLVED
        report.assessment_notes = f"{report.assessment_notes}\n{REPLACEMENT_CANCELLED_NOTE}".strip()
        report.save(update_fields=["status", "assessment_notes", "updated_at"])


def _open_return_reports(contract: RentalContract, items: list[dict], sale_prices: dict) -> None:
    # Biên bản chưa đánh giá từ lượt chăm sóc: hợp đồng đã kết thúc nên không đổi cây nữa.
    contract.damage_reports.filter(status=ReportStatus.PENDING_REVIEW).update(at_return=True)
    for item in items:
        if item["condition"] not in REPORTED_CONDITIONS:
            continue
        if contract.damage_reports.filter(asset=item["asset"], status=ReportStatus.PENDING_REVIEW).exists():
            continue
        PlantDamageReport.objects.create(
            contract=contract,
            asset_id=item["asset"],
            at_return=True,
            evidence_photo=item["photo"],
            staff_notes=item["notes"] or item["condition_display"],
            reference_price=sale_prices[item["asset"]],
        )


@transaction.atomic
def create_return(shipment: ShipPlants, *, user, items: list[dict], notes: str = "") -> RentalReturn:
    """The delivery staff takes every plant back and records its condition; the customer then confirms."""
    shipment, order, contract = _lock(shipment.pk)
    if shipment.status not in RECALL_SHIPMENT or contract.status != RentalContract.ContractStatus.ACTIVE:
        raise ConflictError(RECALL_NOT_READY_ERROR)
    if contract.end_date > timezone.localdate():
        raise ConflictError(RECALL_TOO_EARLY_ERROR)

    # Cây khách đã mua lại (BR-22) ở lại với khách.
    links = {
        str(link.asset_id): link
        for link in order.assets.filter(bought_out_at__isnull=True).select_related("asset", "detail__plant_detail__plant")
    }
    given = [str(item["asset"]) for item in items]
    if len(given) != len(set(given)) or set(given) != set(links):
        raise BusinessRuleError(RECALL_PLANTS_ERROR)

    now = timezone.now()
    recorded, sale_prices = [], {}
    for item in items:
        link = links[str(item["asset"])]
        photo = (item.get("photo") or "").strip()
        if not photo and item["condition"] != Condition.MISSING:
            raise BusinessRuleError(RECALL_PHOTO_ERROR.format(code=link.asset.asset_code))
        variant = link.detail.plant_detail
        recorded.append({
            "asset": str(link.asset_id),
            "asset_code": link.asset.asset_code,
            "plant_name": variant.plant.name,
            "size": variant.size,
            "condition": item["condition"],
            "condition_display": Condition(item["condition"]).label,
            "photo": photo,
            "notes": (item.get("notes") or "").strip(),
        })
        sale_prices[str(link.asset_id)] = variant.sale_price or Decimal("0")
        _recalled_asset(link.asset, item["condition"], contract.contract_code, now)

    _stop_replacements(contract, now)
    _open_return_reports(contract, recorded, sale_prices)
    cancel_future_maintenance_tasks(contract)
    contract.extensions.filter(
        status__in=(RentalExtension.Status.PENDING, RentalExtension.Status.APPROVED)
    ).update(status=RentalExtension.Status.EXPIRED, updated_at=now)

    shipment.status = ShipPlants.ShipStatus.DELIVERED
    shipment.delivered_date = now
    shipment.confirmed_date = now
    shipment.proof_image = next((item["photo"] for item in recorded if item["photo"]), "")
    shipment.shipper_notes = notes.strip()
    shipment.save(
        update_fields=["status", "delivered_date", "confirmed_date", "proof_image", "shipper_notes", "updated_at"]
    )
    contract.status = RentalContract.ContractStatus.SETTLING
    contract.save(update_fields=["status", "updated_at"])
    return RentalReturn.objects.create(
        contract=contract,
        shipment=shipment,
        created_by=user,
        items=recorded,
        notes=notes.strip(),
        confirm_deadline=now + timedelta(hours=RETURN_CONFIRM_HOURS),
    )


def _pending_return(contract: RentalContract) -> RentalReturn:
    ret = contract.returns.select_for_update().filter(status=ReturnStatus.PENDING).first()
    if ret is None:
        raise ConflictError(NO_PENDING_RETURN_ERROR)
    return ret


@transaction.atomic
def confirm_return(contract: RentalContract, *, ip_address: str | None, user_agent: str) -> RentalReturn:
    ret = _pending_return(contract)
    ret.status = ReturnStatus.CONFIRMED
    ret.responded_at = timezone.now()
    ret.ip_address = ip_address
    ret.user_agent = user_agent[:500]
    ret.save(update_fields=["status", "responded_at", "ip_address", "user_agent", "updated_at"])
    return ret


@transaction.atomic
def dispute_return(contract: RentalContract, *, reason: str) -> RentalReturn:
    reason = reason.strip()
    if not reason:
        raise BusinessRuleError(DISPUTE_REQUIRED_ERROR)
    ret = _pending_return(contract)
    ret.status = ReturnStatus.DISPUTED
    ret.responded_at = timezone.now()
    ret.dispute_reason = reason
    ret.save(update_fields=["status", "responded_at", "dispute_reason", "updated_at"])
    return ret


@transaction.atomic
def resolve_return_dispute(ret: RentalReturn, *, user, response: str) -> RentalReturn:
    """The manager answers the customer; any change to a bill goes through the damage report itself."""
    response = response.strip()
    if not response:
        raise BusinessRuleError(RESPONSE_REQUIRED_ERROR)
    ret = RentalReturn.objects.select_for_update().get(pk=ret.pk)
    if ret.status != ReturnStatus.DISPUTED:
        raise ConflictError(NO_DISPUTE_ERROR)
    ret.status = ReturnStatus.RESOLVED
    ret.dispute_response = response
    ret.resolved_by = user
    ret.resolved_at = timezone.now()
    ret.save(update_fields=["status", "dispute_response", "resolved_by", "resolved_at", "updated_at"])
    return ret


def auto_confirm_returns(now=None, *, contract: RentalContract | None = None) -> int:
    """Biên bản thu hồi khách không phản hồi trong 48 giờ thì tự chốt."""
    now = now or timezone.now()
    queryset = RentalReturn.objects.filter(status=ReturnStatus.PENDING, confirm_deadline__lt=now)
    if contract is not None:
        queryset = queryset.filter(contract=contract)
    return queryset.update(status=ReturnStatus.CONFIRMED, auto_confirmed=True, responded_at=now, updated_at=now)


def settlement_blockers(contract: RentalContract) -> list[str]:
    """Why the deposit cannot be settled yet; empty when it can."""
    blockers = []
    ret = latest_return(contract)
    if ret is None:
        if not all_bought_out(contract):
            blockers.append(BLOCK_NO_RETURN)
    elif ret.status == ReturnStatus.PENDING:
        blockers.append(BLOCK_RETURN_PENDING)
    elif ret.status == ReturnStatus.DISPUTED:
        blockers.append(BLOCK_RETURN_DISPUTED)
    reports = contract.damage_reports.all()
    if reports.filter(status__in=(ReportStatus.PENDING_REVIEW, ReportStatus.REPLACING)).exists():
        blockers.append(BLOCK_DAMAGE_REVIEW)
    if reports.filter(compensation_status__in=(Compensation.PENDING, Compensation.DISPUTED)).exists():
        blockers.append(BLOCK_COMPENSATION_OPEN)
    return blockers


def _deposit_payment(contract: RentalContract) -> Transaction | None:
    paid = contract.transactions.filter(status=Transaction.TransactionStatus.SUCCESS).order_by("-transaction_date")
    return paid.filter(transaction_type=Transaction.TransactionType.RENTAL_DEPOSIT).first() or paid.first()


def _close(settlement: DepositSettlement, order: RentalOrder, contract: RentalContract) -> None:
    now = timezone.now()
    settlement.status = SettlementStatus.COMPLETED
    settlement.completed_at = now
    settlement.save(update_fields=["status", "completed_at", "updated_at"])
    contract.status = RentalContract.ContractStatus.COMPLETED
    contract.save(update_fields=["status", "updated_at"])
    order.status = RentalOrder.RentalStatus.COMPLETED
    order.save(update_fields=["status", "updated_at"])


@transaction.atomic
def create_settlement(contract: RentalContract, *, user, notes: str = "") -> DepositSettlement:
    """Phiếu quyết toán cọc: hoàn lại = cọc − nợ thuê − bồi thường − phí (bước 8)."""
    order = RentalOrder.objects.select_for_update().get(pk=contract.rental_order_id)
    contract = RentalContract.objects.select_for_update().get(pk=contract.pk)
    if hasattr(contract, "settlement"):
        raise ConflictError(SETTLEMENT_EXISTS_ERROR)
    if contract.status != RentalContract.ContractStatus.SETTLING:
        raise ConflictError(SETTLEMENT_NOT_READY_ERROR.format(reasons=BLOCK_NO_RETURN))
    blockers = settlement_blockers(contract)
    if blockers:
        raise ConflictError(SETTLEMENT_NOT_READY_ERROR.format(reasons="; ".join(blockers)))

    deposit = order.deposit_amount
    # Hóa đơn tháng đã phát hành mà khách chưa trả (BR-12, BR-13).
    rent_owed = invoice_rent_owed(contract)
    fee = Decimal("0")
    compensation = owed_compensation(contract)
    # Cây khách mua lại và chọn cấn trừ vào cọc (BR-22); yêu cầu mua lại chưa trả thì hủy.
    contract.buyouts.filter(status=RentalBuyout.Status.PENDING_PAYMENT).update(
        status=RentalBuyout.Status.CANCELLED, updated_at=timezone.now()
    )
    buyout = deposit_buyouts(contract)
    lines = [
        {
            "asset_code": report.asset.asset_code,
            "plant_name": report.asset.plant_detail.plant.name,
            "severity": report.get_severity_display(),
            "amount": str(report.compensation_amount),
        }
        for report in contract.damage_reports.select_related("asset__plant_detail__plant").filter(
            compensation_status=Compensation.ACCEPTED
        )
    ]
    balance = deposit - rent_owed - compensation - buyout - fee
    ret = latest_return(contract)
    settlement = DepositSettlement(
        contract=contract,
        deposit_amount=deposit,
        rent_owed=rent_owed,
        compensation_amount=compensation,
        buyout_amount=buyout,
        fee_amount=fee,
        refund_amount=max(balance, Decimal("0")),
        amount_due=max(-balance, Decimal("0")),
        compensation_lines=lines,
        notes=notes.strip(),
        created_by=user,
    )
    if balance > 0:
        payment = _deposit_payment(contract)
        if payment is None:
            raise ConflictError(NO_DEPOSIT_PAYMENT_ERROR)
        settlement.refund = Refund.objects.create(
            transaction=payment,
            refund_code=f"{REFUND_CODE_PREFIX}{timezone.localdate():%Y%m%d}{secrets.token_hex(3).upper()}",
            amount=balance,
            reason=REFUND_REASON.format(
                code=contract.contract_code, deposit=deposit, compensation=compensation, rent=rent_owed, buyout=buyout
            ),
        )
        settlement.status = SettlementStatus.REFUNDING
        settlement.refund_due_date = add_workdays(
            timezone.localdate(ret.created_at) if ret else timezone.localdate(), REFUND_WITHIN_WORKDAYS
        )
    elif balance < 0:
        settlement.status = SettlementStatus.AWAITING_PAYMENT
        settlement.payment_due_date = timezone.localdate() + timedelta(days=SHORTFALL_PAYMENT_DAYS)
    else:
        settlement.status = SettlementStatus.COMPLETED
    settlement.save()
    if settlement.status == SettlementStatus.COMPLETED:
        _close(settlement, order, contract)
    notify(
        order.user,
        kind="SETTLEMENT",
        title=SETTLEMENT_NOTICE(contract=contract.contract_code),
        link="/orders?tab=RENTALS",
    )
    return settlement


def _lock_refunding(settlement: DepositSettlement):
    contract = settlement.contract
    order = RentalOrder.objects.select_for_update().get(pk=contract.rental_order_id)
    contract = RentalContract.objects.select_for_update().get(pk=contract.pk)
    settlement = DepositSettlement.objects.select_for_update().get(pk=settlement.pk)
    refund = Refund.objects.select_for_update().filter(pk=settlement.refund_id).first()
    if settlement.status != SettlementStatus.REFUNDING or refund is None or refund.status != Refund.RefundStatus.PENDING:
        raise ConflictError(NOT_REFUNDING_ERROR)
    return settlement, refund, order, contract


def _finish_refund(refund: Refund, *, user, method: str, notes: str = "", receipt: str = "", gateway=None):
    refund.status = Refund.RefundStatus.COMPLETED
    refund.method = method
    refund.processed_by = user
    refund.processed_at = timezone.now()
    refund.notes = notes.strip()
    refund.receipt_image = receipt
    refund.gateway_response = gateway or {}
    refund.save(update_fields=[
        "status", "method", "processed_by", "processed_at", "notes", "receipt_image", "gateway_response", "updated_at"
    ])


@transaction.atomic
def refund_via_vnpay(settlement: DepositSettlement, *, user, ip_address: str) -> DepositSettlement:
    """BR-08: send the deposit back to the card or account that paid it."""
    if not vnpay_enabled():
        raise BusinessRuleError(VNPAY_UNAVAILABLE_ERROR)
    # Giữ khóa trong lúc gọi VNPay để hai lần bấm không gửi hai lệnh hoàn.
    settlement, refund, order, contract = _lock_refunding(settlement)
    payment = refund.transaction
    if payment.payment_method != Transaction.PaymentMethod.VNPAY or payment.status != Transaction.TransactionStatus.SUCCESS:
        raise BusinessRuleError(NO_DEPOSIT_PAYMENT_ERROR)
    try:
        result = request_vnpay_refund(
            payment, refund.amount, created_by=getattr(user, "email", "") or "plantify", ip_address=ip_address
        )
    except VNPayRefundUnavailable:
        logger.warning("VNPay refund unreachable for %s", refund.refund_code, exc_info=True)
        raise BusinessRuleError(VNPAY_REFUND_UNREACHABLE_ERROR)
    if not result.ok:
        message = VNPAY_REFUND_MESSAGES.get(result.code) or result.message or VNPAY_REFUND_MESSAGES["99"]
        raise BusinessRuleError(VNPAY_REFUND_FAILED_ERROR.format(code=result.code, message=message))
    _finish_refund(refund, user=user, method=Refund.RefundMethod.VNPAY, gateway=result.data)
    _close(settlement, order, contract)
    return settlement


@transaction.atomic
def refund_manually(settlement: DepositSettlement, *, user, receipt_image: str, notes: str = "") -> DepositSettlement:
    """Khi VNPay không hoàn được: quản lý chuyển khoản rồi tải biên lai lên."""
    receipt_image = (receipt_image or "").strip()
    if not receipt_image:
        raise BusinessRuleError(RECEIPT_REQUIRED_ERROR)
    settlement, refund, order, contract = _lock_refunding(settlement)
    _finish_refund(refund, user=user, method=Refund.RefundMethod.BANK_TRANSFER, notes=notes, receipt=receipt_image)
    _close(settlement, order, contract)
    return settlement


@transaction.atomic
def update_refund_account(
    contract: RentalContract, *, bank_name: str, account_number: str, account_holder: str
) -> DepositSettlement:
    """Khách khai tài khoản nhận hoàn cọc; sửa được cho tới khi cửa hàng hoàn xong."""
    settlement = DepositSettlement.objects.select_for_update().filter(contract=contract).first()
    if settlement is None or settlement.status != SettlementStatus.REFUNDING:
        raise ConflictError(REFUND_ACCOUNT_LOCKED_ERROR)
    account_number = "".join(account_number.split())
    if not account_number.isdigit() or not 6 <= len(account_number) <= 20:
        raise BusinessRuleError(REFUND_ACCOUNT_NUMBER_ERROR)
    settlement.refund_bank_name = bank_name.strip()
    settlement.refund_account_number = account_number
    settlement.refund_account_holder = " ".join(account_holder.split()).upper()
    settlement.refund_account_updated_at = timezone.now()
    settlement.save(update_fields=[
        "refund_bank_name", "refund_account_number", "refund_account_holder", "refund_account_updated_at", "updated_at"
    ])
    notify_admins(
        kind="SETTLEMENT", title=REFUND_ACCOUNT_UPDATED(contract=contract.contract_code), link="/admin/closings"
    )
    return settlement


def ask_for_refund_account(settlement: DepositSettlement) -> None:
    """VNPay không hoàn được: nhắc khách khai tài khoản nếu chưa có."""
    if settlement.refund_account_number:
        return
    order = settlement.contract.rental_order
    notify(
        order.user,
        kind="SETTLEMENT",
        title=REFUND_ACCOUNT_NEEDED(contract=settlement.contract.contract_code),
        body=REFUND_ACCOUNT_NEEDED_BODY,
        link="/orders?tab=RENTALS",
    )


def payable_settlement(contract: RentalContract) -> DepositSettlement:
    settlement = DepositSettlement.objects.select_for_update().filter(contract=contract).first()
    if settlement is None or settlement.status != SettlementStatus.AWAITING_PAYMENT:
        raise ConflictError(NOT_AWAITING_PAYMENT_ERROR)
    return settlement


def mark_settlement_paid(order: RentalOrder) -> None:
    """Called with the order locked, once VNPay confirms the shortfall."""
    contract = RentalContract.objects.select_for_update().get(rental_order=order)
    settlement = DepositSettlement.objects.select_for_update().filter(contract=contract).first()
    if settlement is None or settlement.status != SettlementStatus.AWAITING_PAYMENT:
        logger.warning("Settlement paid for contract %s that owes nothing", contract.contract_code)
        return
    _close(settlement, order, contract)
