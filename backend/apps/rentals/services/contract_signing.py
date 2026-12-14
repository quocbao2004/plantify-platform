"""Customers sign their draft contract online with a code sent to their email."""
import hashlib
import json
import logging
import secrets
from dataclasses import dataclass
from datetime import timedelta
from html import escape
from smtplib import SMTPException
from uuid import UUID

from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from django.utils.crypto import constant_time_compare, salted_hmac

from apps.rentals.constants.contracts import DOCUMENT_EMPTY_ERROR
from apps.rentals.constants.signing import (
    CODE_EMAIL_BODY,
    CODE_EMAIL_SUBJECT,
    CODE_EXPIRED_ERROR,
    CODE_LIMIT_ERROR,
    CODE_SEND_ERROR,
    CODE_WRONG_ERROR,
    CONTRACT_CHANGED_ERROR,
    NOT_SIGNABLE_ERROR,
    SIGNATURE_LINE,
    SIGNING_CODE_DIGITS,
    SIGNING_CODE_LIFETIME,
    SIGNING_CODE_MAX_ATTEMPTS,
    SIGNING_CODE_RESEND_DELAY,
    SIGNING_CODES_PER_HOUR,
    SIGNING_EXPIRED_REASON,
    SIGNING_START_DATE_PASSED_ERROR,
)
from apps.rentals.models import ContractSignature, RentalContract, RentalOrder
from apps.rentals.services.contract_documents import is_blank_document, render_saved_contract
from apps.rentals.services.contracts import change_contract_status, ensure_signing_open
from apps.rentals.services.rental_requests import cancel_rental_order
from config.exceptions import BusinessRuleError, ConflictError

logger = logging.getLogger("plantify")

ContractStatus = RentalContract.ContractStatus


@dataclass
class SentCode:
    email: str
    resend_in: int


def document_version(contract: RentalContract) -> str:
    """Changes whenever the printed contract does, so nobody signs a text they have not read."""
    document = json.dumps(render_saved_contract(contract), sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(document.encode()).hexdigest()


def _lock_signable_contract(contract_id: UUID) -> RentalContract:
    contract = RentalContract.objects.select_for_update().filter(pk=contract_id).first()
    if (
        contract is None
        or contract.status != ContractStatus.DRAFT
        or contract.rental_order.status != RentalOrder.RentalStatus.APPROVED
    ):
        raise ConflictError(NOT_SIGNABLE_ERROR)
    ensure_signing_open(contract)
    if contract.start_date < timezone.localdate():
        raise ConflictError(SIGNING_START_DATE_PASSED_ERROR)
    if is_blank_document(contract.content):
        raise ConflictError(DOCUMENT_EMPTY_ERROR)
    return contract


def _hash_code(signature: ContractSignature, code: str) -> str:
    return salted_hmac("plantify.contract.sign", f"{signature.pk}:{code}", algorithm="sha256").hexdigest()


def _mask_email(email: str) -> str:
    name, _, domain = email.partition("@")
    return f"{name[:2]}***@{domain}"


def send_signing_code(contract_id: UUID, version: str) -> SentCode:
    """Email a code for the version the customer is reading. Repeating at once sends nothing new."""
    now = timezone.now()
    with transaction.atomic():
        contract = _lock_signable_contract(contract_id)
        if document_version(contract) != version:
            raise ConflictError(CONTRACT_CHANGED_ERROR)

        customer = contract.rental_order.user
        latest = contract.signatures.first()
        if latest and latest.document_version == version and latest.email == customer.email:
            wait = latest.created_at + SIGNING_CODE_RESEND_DELAY - now
            if wait.total_seconds() > 0:
                return SentCode(_mask_email(latest.email), int(wait.total_seconds()) + 1)
        sent_lately = contract.signatures.filter(created_at__gt=now - timedelta(hours=1))
        if sent_lately.count() >= SIGNING_CODES_PER_HOUR:
            raise BusinessRuleError(CODE_LIMIT_ERROR, code="TOO_MANY_REQUESTS", status_code=429)

        code = f"{secrets.randbelow(10 ** SIGNING_CODE_DIGITS):0{SIGNING_CODE_DIGITS}d}"
        signature = ContractSignature(
            contract=contract,
            email=customer.email,
            document_version=version,
            expires_at=now + SIGNING_CODE_LIFETIME,
        )
        signature.code_hash = _hash_code(signature, code)
        signature.save()

    # Gửi ngoài giao dịch để không giữ khóa hợp đồng trong lúc chờ máy chủ email.
    try:
        send_mail(
            CODE_EMAIL_SUBJECT,
            CODE_EMAIL_BODY.format(
                name=customer.full_name,
                contract_code=contract.contract_code,
                code=code,
                minutes=int(SIGNING_CODE_LIFETIME.total_seconds() // 60),
            ),
            None,
            [customer.email],
        )
    except (SMTPException, OSError) as exc:
        logger.exception("Contract signing code could not be sent")
        signature.delete()
        raise BusinessRuleError(CODE_SEND_ERROR, code="EMAIL_UNAVAILABLE", status_code=503) from exc
    return SentCode(_mask_email(customer.email), int(SIGNING_CODE_RESEND_DELAY.total_seconds()))


def sign_contract(
    contract_id: UUID, code: str, *, ip_address: str | None = None, user_agent: str = ""
) -> RentalContract:
    """Sign with the latest code; the printed contract is frozen from here on."""
    with transaction.atomic():
        contract = _lock_signable_contract(contract_id)
        signature = contract.signatures.first()
        now = timezone.now()
        if (
            signature is None
            or signature.expires_at <= now
            or signature.failed_attempts >= SIGNING_CODE_MAX_ATTEMPTS
        ):
            raise BusinessRuleError(CODE_EXPIRED_ERROR)
        if signature.document_version != document_version(contract):
            raise ConflictError(CONTRACT_CHANGED_ERROR)

        if constant_time_compare(signature.code_hash, _hash_code(signature, code)):
            signature.signed_at = now
            signature.ip_address = ip_address
            signature.user_agent = user_agent[: ContractSignature._meta.get_field("user_agent").max_length]
            signature.save(update_fields=["signed_at", "ip_address", "user_agent", "updated_at"])
            contract.signed_date = now
            line = SIGNATURE_LINE.format(
                name=contract.lessee_info.get("name") or contract.rental_order.recipient_name,
                time=f"{timezone.localtime(now):%H:%M ngày %d/%m/%Y}",
                email=signature.email,
            )
            change_contract_status(
                contract, ContractStatus.ACTIVE, signature_html=f"<p><em>{escape(line)}</em></p>"
            )
            return contract

        signature.failed_attempts += 1
        signature.save(update_fields=["failed_attempts", "updated_at"])
    # Báo lỗi sau khi giao dịch xong, nếu không số lần nhập sai sẽ bị hoàn lại.
    remaining = SIGNING_CODE_MAX_ATTEMPTS - signature.failed_attempts
    raise BusinessRuleError(CODE_WRONG_ERROR.format(remaining=remaining) if remaining else CODE_EXPIRED_ERROR)


def expire_unsigned_orders() -> int:
    """Cancel approved orders whose contract was not signed in time, releasing their plants."""
    overdue = RentalOrder.objects.filter(
        status=RentalOrder.RentalStatus.APPROVED,
        contract__status=ContractStatus.DRAFT,
        contract__sign_deadline__lte=timezone.now(),
    )
    cancelled = 0
    for order in overdue:
        try:
            cancel_rental_order(order, SIGNING_EXPIRED_REASON)
        except ConflictError:
            # Đơn vừa được xử lý ở nơi khác.
            continue
        cancelled += 1
    return cancelled
