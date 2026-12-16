import logging
import re
import secrets
import time
from django.conf import settings
from django.core.cache import cache
from django.core.mail import send_mail
from django.db import transaction
from apps.accounts.models import User
from apps.accounts.constants import (
    FULL_NAME_INVALID_ERROR,
    FULL_NAME_MAX_LENGTH,
    FULL_NAME_MIN_LENGTH,
    ID_CARD_INVALID_ERROR,
    ID_CARD_REGEX,
    PHONE_ALREADY_EXISTS_ERROR,
    PHONE_INVALID_ERROR,
    PHONE_OTP_CACHE_PREFIX,
    PHONE_OTP_COOLDOWN_ERROR,
    PHONE_OTP_EMAIL_BODY,
    PHONE_OTP_EMAIL_SUBJECT,
    PHONE_OTP_EXPIRED_ERROR,
    PHONE_OTP_INVALID_ERROR,
    PHONE_OTP_LENGTH,
    PHONE_OTP_MAX_ATTEMPTS,
    PHONE_OTP_REQUIRED_ERROR,
    PHONE_OTP_RESEND_COOLDOWN_SECONDS,
    PHONE_OTP_SEND_FAILED_ERROR,
    PHONE_OTP_SENT_MESSAGE,
    PHONE_OTP_TOO_MANY_ATTEMPTS_ERROR,
    PHONE_OTP_TTL_SECONDS,
    PHONE_OTP_VERIFIED_MESSAGE,
    PHONE_REGEX,
    PHONE_REQUIRED_ERROR,
    PHONE_UNCHANGED_ERROR,
)
from apps.common.exceptions import ConflictError

logger = logging.getLogger(__name__)


def _otp_cache_key(user: User) -> str:
    return f"{PHONE_OTP_CACHE_PREFIX}:{user.id}"


def _validate_phone_value(user: User, clean_phone: str) -> None:
    if not clean_phone:
        raise ConflictError({"phone": [PHONE_REQUIRED_ERROR]})
    if not re.match(PHONE_REGEX, clean_phone):
        raise ConflictError({"phone": [PHONE_INVALID_ERROR]})
    if User.objects.filter(phone=clean_phone).exclude(id=user.id).exists():
        raise ConflictError({"phone": [PHONE_ALREADY_EXISTS_ERROR]})


def request_phone_change_otp(user: User, new_phone: str | None = None) -> dict:
    """Generate and email a 6-digit OTP to the user's Gmail for changing an existing phone number."""
    if new_phone is not None:
        clean_new_phone = new_phone.strip()
        _validate_phone_value(user, clean_new_phone)
        if clean_new_phone == (user.phone or "").strip():
            raise ConflictError({"phone": [PHONE_UNCHANGED_ERROR]})

    cache_key = _otp_cache_key(user)
    existing = cache.get(cache_key)
    now_ts = int(time.time())
    if existing and isinstance(existing, dict):
        elapsed = now_ts - int(existing.get("created_at", 0))
        remaining = PHONE_OTP_RESEND_COOLDOWN_SECONDS - elapsed
        if remaining > 0:
            raise ConflictError(
                {"otp_code": [PHONE_OTP_COOLDOWN_ERROR.format(seconds=remaining)]}
            )

    otp_code = f"{secrets.randbelow(10 ** PHONE_OTP_LENGTH):0{PHONE_OTP_LENGTH}d}"
    cache.set(
        cache_key,
        {
            "otp": otp_code,
            "attempts": 0,
            "verified": False,
            "created_at": now_ts,
        },
        timeout=PHONE_OTP_TTL_SECONDS,
    )

    try:
        send_mail(
            subject=PHONE_OTP_EMAIL_SUBJECT,
            message=PHONE_OTP_EMAIL_BODY.format(
                full_name=user.full_name or user.email,
                otp_code=otp_code,
                minutes=PHONE_OTP_TTL_SECONDS // 60,
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,
        )
    except Exception as exc:
        logger.exception("Failed to send phone change OTP email to %s", user.email)
        cache.delete(cache_key)
        raise ConflictError({"otp_code": [PHONE_OTP_SEND_FAILED_ERROR]}) from exc

    response = {
        "message": PHONE_OTP_SENT_MESSAGE,
        "expires_in": PHONE_OTP_TTL_SECONDS,
        "cooldown": PHONE_OTP_RESEND_COOLDOWN_SECONDS,
    }
    if (
        settings.DEBUG
        and settings.EMAIL_BACKEND == "django.core.mail.backends.console.EmailBackend"
    ):
        response["dev_otp"] = otp_code
    return response


def verify_phone_change_otp(user: User, otp_code: str) -> dict:
    """Verify the 6-digit OTP sent to user's Gmail and mark the session verified."""
    cache_key = _otp_cache_key(user)
    entry = cache.get(cache_key)
    if not entry or not isinstance(entry, dict):
        raise ConflictError({"otp_code": [PHONE_OTP_EXPIRED_ERROR]})

    attempts = int(entry.get("attempts", 0))
    if attempts >= PHONE_OTP_MAX_ATTEMPTS:
        cache.delete(cache_key)
        raise ConflictError({"otp_code": [PHONE_OTP_TOO_MANY_ATTEMPTS_ERROR]})

    clean_otp = (otp_code or "").strip()
    if not clean_otp or not secrets.compare_digest(clean_otp, str(entry.get("otp", ""))):
        attempts += 1
        if attempts >= PHONE_OTP_MAX_ATTEMPTS:
            cache.delete(cache_key)
            raise ConflictError({"otp_code": [PHONE_OTP_TOO_MANY_ATTEMPTS_ERROR]})
        entry["attempts"] = attempts
        cache.set(cache_key, entry, timeout=PHONE_OTP_TTL_SECONDS)
        raise ConflictError({"otp_code": [PHONE_OTP_INVALID_ERROR]})

    entry["verified"] = True
    cache.set(cache_key, entry, timeout=PHONE_OTP_TTL_SECONDS)
    return {
        "verified": True,
        "message": PHONE_OTP_VERIFIED_MESSAGE,
    }


@transaction.atomic
def update_profile(
    user: User,
    *,
    full_name: str | None = None,
    phone: str | None = None,
    otp_code: str | None = None,
    ward_address: str | None = None,
    street_address: str | None = None,
    id_card: str | None = None,
) -> User:
    """Update profile info; require verified Gmail OTP only when changing an existing phone number."""
    update_fields = ["updated_at"]
    if full_name is not None:
        clean_name = full_name.strip()
        if len(clean_name) < FULL_NAME_MIN_LENGTH or len(clean_name) > FULL_NAME_MAX_LENGTH:
            raise ConflictError({"full_name": [FULL_NAME_INVALID_ERROR]})
        user.full_name = clean_name
        update_fields.append("full_name")

    if phone is not None:
        clean_phone = phone.strip()
        current_phone = (user.phone or "").strip()
        if clean_phone != current_phone:
            _validate_phone_value(user, clean_phone)
            if current_phone:
                cache_key = _otp_cache_key(user)
                entry = cache.get(cache_key)
                is_verified = bool(entry and entry.get("verified"))
                if not is_verified:
                    if not otp_code:
                        raise ConflictError({"otp_code": [PHONE_OTP_REQUIRED_ERROR]})
                    verify_phone_change_otp(user, otp_code)
                cache.delete(cache_key)
            user.phone = clean_phone
            update_fields.append("phone")

    if ward_address is not None or street_address is not None:
        clean_ward = (
            ward_address.strip()
            if ward_address is not None
            else (user.ward_address or "").strip()
        )
        clean_street = (
            street_address.strip()
            if street_address is not None
            else (user.street_address or "").strip()
        )
        user.ward_address = clean_ward
        user.street_address = clean_street
        if clean_street and clean_ward:
            user.address = f"{clean_street}, {clean_ward}"
        else:
            user.address = clean_street or clean_ward
        update_fields.extend(["ward_address", "street_address", "address"])

    if id_card is not None:
        clean_id_card = id_card.strip()
        if clean_id_card and not re.match(ID_CARD_REGEX, clean_id_card):
            raise ConflictError({"id_card": [ID_CARD_INVALID_ERROR]})
        user.id_card = clean_id_card
        update_fields.append("id_card")

    user.save(update_fields=update_fields)
    return user
