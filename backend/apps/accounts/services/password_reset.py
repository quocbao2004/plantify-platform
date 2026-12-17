"""Forgotten password (one-time email link) and password change for signed-in users."""
import logging

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.core.mail import send_mail
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode

from apps.accounts.constants.messages import (
    PASSWORD_CURRENT_WRONG_ERROR,
    PASSWORD_RESET_CACHE_PREFIX,
    PASSWORD_RESET_COOLDOWN_SECONDS,
    PASSWORD_RESET_EMAIL_BODY,
    PASSWORD_RESET_EMAIL_SUBJECT,
    PASSWORD_RESET_LINK_INVALID_ERROR,
    PASSWORD_RESET_PATH,
    PASSWORD_SAME_AS_OLD_ERROR,
)
from apps.accounts.models import User
from apps.accounts.utils.normalize_email import normalize_email_address
from apps.common.exceptions import BusinessRuleError

logger = logging.getLogger(__name__)


def reset_link(user: User) -> str:
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    return f"{settings.FRONTEND_URL.rstrip('/')}{PASSWORD_RESET_PATH}?uid={uid}&token={token}"


def request_password_reset(email: str) -> None:
    """Email a reset link when the address belongs to an active account.

    The caller always answers the same way, so the response never tells whether an email is registered.
    Repeated requests for one address within the cooldown send nothing new.
    """
    normalized = normalize_email_address(email).lower()
    user = User.objects.filter(email__iexact=normalized, is_active=True).first()
    if user is None:
        return
    cooldown_key = f"{PASSWORD_RESET_CACHE_PREFIX}:{user.pk}"
    if not cache.add(cooldown_key, True, timeout=PASSWORD_RESET_COOLDOWN_SECONDS):
        return
    try:
        send_mail(
            subject=PASSWORD_RESET_EMAIL_SUBJECT,
            message=PASSWORD_RESET_EMAIL_BODY.format(
                full_name=user.full_name or user.email,
                link=reset_link(user),
                minutes=settings.PASSWORD_RESET_TIMEOUT // 60,
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
            fail_silently=False,
        )
    except Exception:
        # Không báo lỗi cho người gửi để khỏi lộ email đã đăng ký; cho phép gửi lại ngay.
        cache.delete(cooldown_key)
        logger.exception("Password reset email could not be sent")


def user_from_reset_link(uid: str, token: str) -> User:
    try:
        user = User.objects.get(pk=force_str(urlsafe_base64_decode(uid)), is_active=True)
    except (TypeError, ValueError, OverflowError, User.DoesNotExist):
        user = None
    if user is None or not default_token_generator.check_token(user, token):
        raise BusinessRuleError({"token": [PASSWORD_RESET_LINK_INVALID_ERROR]}, code="INVALID_RESET_LINK")
    return user


def reset_password(user: User, new_password: str) -> None:
    """Set the new password; the link stops working because the token is tied to the old password hash."""
    user.set_password(new_password)
    user.save(update_fields=["password", "updated_at"])
    cache.delete(f"{PASSWORD_RESET_CACHE_PREFIX}:{user.pk}")


def change_password(user: User, current_password: str, new_password: str) -> None:
    if not user.check_password(current_password):
        raise BusinessRuleError({"current_password": [PASSWORD_CURRENT_WRONG_ERROR]}, code="WRONG_PASSWORD")
    if current_password == new_password:
        raise BusinessRuleError({"new_password": [PASSWORD_SAME_AS_OLD_ERROR]}, code="PASSWORD_UNCHANGED")
    user.set_password(new_password)
    user.save(update_fields=["password", "updated_at"])
