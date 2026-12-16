"""Create rental contracts and move them through their life cycle."""
import secrets
from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.rentals.constants.contracts import (
    CONTRACT_CODE_ERROR,
    CONTRACT_CODE_MAX_ATTEMPTS,
    CONTRACT_CODE_PREFIX,
    CONTRACT_DELETE_ERROR,
    CONTRACT_LOCKED_ERROR,
    CONTRACT_TRANSITION_ERROR,
    DOCUMENT_EMPTY_ERROR,
    ORDER_HAS_CONTRACT_ERROR,
    ORDER_NOT_AVAILABLE_ERROR,
)
from apps.rentals.constants.payments import PAYMENT_PERIOD
from apps.rentals.constants.signing import SIGNING_EXPIRED_ERROR, SIGNING_PERIOD
from apps.rentals.models import RentalContract, RentalOrder
from apps.rentals.services.availability import ensure_order_available
from apps.rentals.services.care_scheduler import (
    cancel_future_maintenance_tasks,
    generate_maintenance_schedule,
)
from apps.rentals.services.contract_documents import is_blank_document, render_saved_contract
from config.exceptions import BusinessRuleError, ConflictError

ContractStatus = RentalContract.ContractStatus
RentalStatus = RentalOrder.RentalStatus

# Đơn ở các trạng thái này mới được lập hợp đồng.
CONTRACTABLE_ORDER_STATUSES = (RentalStatus.PENDING, RentalStatus.APPROVED)

CONTRACT_TRANSITIONS = {
    ContractStatus.DRAFT: (ContractStatus.ACTIVE,),
    ContractStatus.ACTIVE: (ContractStatus.COMPLETED, ContractStatus.TERMINATED),
}

# Đơn thuê theo trạng thái hợp đồng. Đơn chỉ sang "Đang trong kỳ thuê" khi bàn giao cây.
ORDER_STATUS_BY_CONTRACT_STATUS = {
    ContractStatus.ACTIVE: RentalStatus.CONTRACT_SIGNED,
    ContractStatus.COMPLETED: RentalStatus.COMPLETED,
    ContractStatus.TERMINATED: RentalStatus.COMPLETED,
}


def _generate_contract_code() -> str:
    prefix = f"{CONTRACT_CODE_PREFIX}-{timezone.localdate():%Y%m%d}"
    for _ in range(CONTRACT_CODE_MAX_ATTEMPTS):
        code = f"{prefix}-{secrets.token_hex(3).upper()}"
        if not RentalContract.objects.filter(contract_code=code).exists():
            return code
    raise ConflictError(CONTRACT_CODE_ERROR)


@transaction.atomic
def create_contract(validated_data: dict[str, Any]) -> RentalContract:
    """Draw up a draft contract; doing so approves an order still waiting for review."""
    order = RentalOrder.objects.select_for_update().get(pk=validated_data["rental_order"].pk)
    if RentalContract.objects.filter(rental_order=order).exists():
        raise ConflictError(ORDER_HAS_CONTRACT_ERROR)
    if order.status not in CONTRACTABLE_ORDER_STATUSES:
        raise ConflictError(ORDER_NOT_AVAILABLE_ERROR)
    if order.status == RentalStatus.PENDING:
        ensure_order_available(order)

    contract = RentalContract.objects.create(
        **{
            **validated_data,
            "rental_order": order,
            "contract_code": validated_data.get("contract_code") or _generate_contract_code(),
            "sign_deadline": timezone.now() + SIGNING_PERIOD,
        }
    )
    if order.status == RentalStatus.PENDING:
        order.status = RentalStatus.APPROVED
        order.save(update_fields=["status", "updated_at"])
    return contract


@transaction.atomic
def update_contract(contract: RentalContract, validated_data: dict[str, Any]) -> RentalContract:
    """Edit a draft, or change the status. A signed contract keeps its content."""
    contract = RentalContract.objects.select_for_update().get(pk=contract.pk)
    changes = dict(validated_data)
    target_status = changes.pop("status", contract.status)

    if changes:
        if contract.status != ContractStatus.DRAFT:
            raise ConflictError(CONTRACT_LOCKED_ERROR)
        if not changes.get("contract_code", True):
            changes.pop("contract_code")
        for name, value in changes.items():
            setattr(contract, name, value)
        contract.save()

    if target_status != contract.status:
        change_contract_status(contract, target_status)
    return contract


def ensure_signing_open(contract: RentalContract) -> None:
    if contract.sign_deadline and contract.sign_deadline <= timezone.now():
        raise ConflictError(SIGNING_EXPIRED_ERROR)


def change_contract_status(contract: RentalContract, target: str, *, signature_html: str = "") -> None:
    """Move a locked contract, inside the caller's transaction, along with its order."""
    if target not in CONTRACT_TRANSITIONS.get(contract.status, ()):
        raise ConflictError(
            CONTRACT_TRANSITION_ERROR.format(
                current=contract.get_status_display(), target=ContractStatus(target).label
            )
        )

    order = RentalOrder.objects.select_for_update().get(pk=contract.rental_order_id)
    if target == ContractStatus.ACTIVE:
        if order.status not in CONTRACTABLE_ORDER_STATUSES:
            raise ConflictError(ORDER_NOT_AVAILABLE_ERROR)
        ensure_signing_open(contract)
        if is_blank_document(contract.content):
            raise BusinessRuleError(DOCUMENT_EMPTY_ERROR)
        contract.signed_date = contract.signed_date or timezone.now()
        document = render_saved_contract(contract)
        contract.signed_document = {**document, "body_html": document["body_html"] + signature_html}

    contract.status = target
    contract.save(update_fields=["status", "signed_date", "signed_document", "updated_at"])
    order.status = ORDER_STATUS_BY_CONTRACT_STATUS[target]
    if target == ContractStatus.ACTIVE:
        order.payment_deadline = timezone.now() + PAYMENT_PERIOD
    order.save(update_fields=["status", "payment_deadline", "updated_at"])

    if target == ContractStatus.ACTIVE:
        generate_maintenance_schedule(contract)
    else:
        cancel_future_maintenance_tasks(contract)


@transaction.atomic
def delete_draft_contract(contract: RentalContract) -> None:
    contract = RentalContract.objects.select_for_update().get(pk=contract.pk)
    if contract.status != ContractStatus.DRAFT:
        raise ConflictError(CONTRACT_DELETE_ERROR)
    contract.delete()
