import re
from django.db import IntegrityError, transaction
from apps.accounts.constants import (
    EMAIL_ALREADY_EXISTS_ERROR,
    PHONE_ALREADY_EXISTS_ERROR,
    PHONE_INVALID_ERROR,
    PHONE_REGEX,
    UserRole,
)
from apps.accounts.models import User
from apps.accounts.services.staff_sync import sync_staff_profile_for_user
from apps.accounts.utils.normalize_email import normalize_email_address
from apps.common.exceptions import ConflictError
from rest_framework.exceptions import ValidationError


@transaction.atomic
def admin_create_user(
    *,
    email: str,
    password: str,
    full_name: str,
    phone: str | None = None,
    role: str = UserRole.CUSTOMER,
    is_active: bool = True,
) -> User:
    """Create a user account from Admin panel with automatic Staff profile synchronization."""
    normalized_email = normalize_email_address(email).lower()
    clean_phone = str(phone).strip() if phone else ""

    if User.objects.filter(email__iexact=normalized_email).exists():
        raise ConflictError({"email": [EMAIL_ALREADY_EXISTS_ERROR]})

    if clean_phone:
        if not re.match(PHONE_REGEX, clean_phone):
            raise ValidationError({"phone": [PHONE_INVALID_ERROR]})
        if User.objects.filter(phone=clean_phone).exists():
            raise ConflictError({"phone": [PHONE_ALREADY_EXISTS_ERROR]})

    try:
        with transaction.atomic():
            user = User.objects.create_user(
                email=normalized_email,
                password=password,
                full_name=full_name.strip(),
                phone=clean_phone or None,
                role=role,
                is_active=is_active,
                is_staff=(role != UserRole.CUSTOMER),
                is_superuser=(role == UserRole.ADMIN),
            )
    except IntegrityError as exc:
        if User.objects.filter(email__iexact=normalized_email).exists():
            raise ConflictError({"email": [EMAIL_ALREADY_EXISTS_ERROR]}) from exc
        if clean_phone and User.objects.filter(phone=clean_phone).exists():
            raise ConflictError({"phone": [PHONE_ALREADY_EXISTS_ERROR]}) from exc
        raise

    sync_staff_profile_for_user(user)
    return user
