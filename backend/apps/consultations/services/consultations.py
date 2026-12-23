from uuid import uuid4

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.consultations.constants import (
    CONSULT_CANCEL_NOT_ALLOWED_ERROR,
    CONSULT_CANCEL_REASON_REQUIRED_ERROR,
    CONSULT_CODE_HEX_LEN,
    CONSULT_CODE_PREFIX,
    CONSULT_INVALID_STATUS_TRANSITION_ERROR,
    CONSULT_STATUS_TRANSITIONS,
    ConsultationStatus,
)
from apps.consultations.models import ConsultationRequest
from apps.consultations.services.limits import enforce_phone_spam_guard
from config.exceptions import BusinessRuleError, ConflictError


def _generate_request_code() -> str:
    today_part = timezone.localdate().strftime("%Y%m%d")
    return f"{CONSULT_CODE_PREFIX}-{today_part}-{uuid4().hex[:CONSULT_CODE_HEX_LEN].upper()}"


def normalize_vn_phone(raw_phone: str) -> str:
    phone = (raw_phone or "").strip().replace(" ", "")
    if phone.startswith("+84"):
        return "0" + phone[3:]
    return phone


@transaction.atomic
def create_consultation(
    *,
    validated_data: dict,
    user: User | None = None,
) -> ConsultationRequest:
    phone = normalize_vn_phone(validated_data["phone"])
    enforce_phone_spam_guard(phone)

    return ConsultationRequest.objects.create(
        request_code=_generate_request_code(),
        user=user if (user and user.is_authenticated) else None,
        plant=validated_data.get("plant"),
        customer_name=validated_data["customer_name"].strip(),
        phone=phone,
        email=(validated_data.get("email") or "").strip(),
        topic=validated_data["topic"],
        space_type=validated_data.get("space_type", ""),
        light_condition=validated_data.get("light_condition", ""),
        budget_range=(validated_data.get("budget_range") or "").strip(),
        preferred_contact_time=(validated_data.get("preferred_contact_time") or "").strip(),
        notes=validated_data["notes"].strip(),
    )


@transaction.atomic
def cancel_my_consultation(
    *,
    consultation_id,
    user: User,
    reason: str = "",
) -> ConsultationRequest:
    consultation = ConsultationRequest.objects.select_for_update().get(
        pk=consultation_id,
        user=user,
    )
    if consultation.status != ConsultationStatus.PENDING:
        raise ConflictError(CONSULT_CANCEL_NOT_ALLOWED_ERROR)

    consultation.status = ConsultationStatus.CANCELLED
    consultation.cancel_reason = reason.strip() or "Khách hàng hủy yêu cầu"
    consultation.save(update_fields=["status", "cancel_reason", "updated_at"])
    return consultation


@transaction.atomic
def update_consultation_by_admin(
    *,
    consultation_id,
    actor: User,
    status: str | None = None,
    consultation_result: str | None = None,
    internal_note: str | None = None,
    cancel_reason: str | None = None,
) -> ConsultationRequest:
    consultation = ConsultationRequest.objects.select_for_update().get(pk=consultation_id)
    update_fields = ["updated_at"]
    now = timezone.now()

    if status is not None and status != consultation.status:
        allowed = CONSULT_STATUS_TRANSITIONS.get(consultation.status, ())
        if status not in allowed:
            raise BusinessRuleError(CONSULT_INVALID_STATUS_TRANSITION_ERROR)

        if status == ConsultationStatus.CANCELLED and not (cancel_reason or "").strip():
            raise BusinessRuleError(CONSULT_CANCEL_REASON_REQUIRED_ERROR)

        consultation.status = status
        update_fields.append("status")

        if consultation.assigned_to_id is None:
            consultation.assigned_to = actor
            update_fields.append("assigned_to")

        if status == ConsultationStatus.IN_PROGRESS and consultation.contacted_at is None:
            consultation.contacted_at = now
            update_fields.append("contacted_at")

        if status == ConsultationStatus.COMPLETED:
            if consultation.contacted_at is None:
                consultation.contacted_at = now
                update_fields.append("contacted_at")
            consultation.completed_at = now
            update_fields.append("completed_at")

    if consultation_result is not None:
        consultation.consultation_result = consultation_result.strip()
        update_fields.append("consultation_result")

    if internal_note is not None:
        consultation.internal_note = internal_note.strip()
        update_fields.append("internal_note")

    if cancel_reason is not None and cancel_reason.strip():
        consultation.cancel_reason = cancel_reason.strip()
        update_fields.append("cancel_reason")

    consultation.save(update_fields=list(dict.fromkeys(update_fields)))
    return consultation
