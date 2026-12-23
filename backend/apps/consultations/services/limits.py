import time
from datetime import timedelta

from django.core.cache import cache
from django.utils import timezone
from django.utils.crypto import salted_hmac
from rest_framework.exceptions import Throttled

from apps.chat.limits import client_address
from apps.consultations.constants import (
    CONSULT_MAX_ACTIVE_PER_PHONE,
    CONSULT_PHONE_COOLDOWN_ERROR,
    CONSULT_PHONE_COOLDOWN_MINUTES,
    CONSULT_PHONE_DUPLICATE_ERROR,
    CONSULT_RATE_LIMIT_ERROR,
    CONSULT_RATE_LIMIT_MAX_REQUESTS,
    CONSULT_RATE_LIMIT_WINDOW_SECONDS,
    ConsultationStatus,
)
from apps.consultations.models import ConsultationRequest
from config.exceptions import ConflictError


def _rate_cache_key(meta: dict) -> str:
    ip = client_address(meta)
    fingerprint = salted_hmac("plantify.consultations.rate", ip, algorithm="sha256").hexdigest()
    window = int(time.time()) // CONSULT_RATE_LIMIT_WINDOW_SECONDS
    return f"consultations:rate:{fingerprint}:{window}"


def enforce_consultation_rate_limit(meta: dict) -> None:
    """Allow at most 5 consultation submissions per IP per hour."""
    key = _rate_cache_key(meta)
    if cache.add(key, 1, timeout=CONSULT_RATE_LIMIT_WINDOW_SECONDS):
        count = 1
    else:
        count = cache.incr(key)
    if count > CONSULT_RATE_LIMIT_MAX_REQUESTS:
        raise Throttled(
            wait=CONSULT_RATE_LIMIT_WINDOW_SECONDS,
            detail=CONSULT_RATE_LIMIT_ERROR,
        )


def enforce_phone_spam_guard(phone: str) -> None:
    """Prevent duplicate active consultation requests or rapid resubmissions from the same phone."""
    active_count = ConsultationRequest.objects.filter(
        phone=phone,
        status__in=[ConsultationStatus.PENDING, ConsultationStatus.IN_PROGRESS],
    ).count()
    if active_count >= CONSULT_MAX_ACTIVE_PER_PHONE:
        raise ConflictError(CONSULT_PHONE_DUPLICATE_ERROR)

    cooldown_since = timezone.now() - timedelta(minutes=CONSULT_PHONE_COOLDOWN_MINUTES)
    recent_exists = ConsultationRequest.objects.filter(
        phone=phone,
        created_at__gte=cooldown_since,
    ).exists()
    if recent_exists:
        raise ConflictError(CONSULT_PHONE_COOLDOWN_ERROR)
