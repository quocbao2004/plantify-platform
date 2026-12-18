"""Tạo thông báo trong web. Lỗi khi ghi thông báo không bao giờ làm hỏng nghiệp vụ gọi nó."""
import logging

from django.contrib.auth import get_user_model
from django.db import transaction

from apps.accounts.constants.choices import UserRole

logger = logging.getLogger("plantify")


def notify(user, *, kind: str, title: str, body: str = "", link: str = "") -> None:
    """Gửi một thông báo sau khi transaction hiện tại commit (rollback thì không gửi)."""
    if user is None:
        return
    user_id = getattr(user, "pk", user)

    def create():
        from apps.notifications.models import Notification

        try:
            Notification.objects.create(
                user_id=user_id, kind=kind, title=title[:200], body=body, link=link[:255]
            )
        except Exception:  # noqa: BLE001
            logger.exception("Could not store notification %s for %s", kind, user_id)

    transaction.on_commit(create)


def admin_users():
    return get_user_model().objects.filter(role=UserRole.ADMIN, is_active=True)


def notify_admins(*, kind: str, title: str, body: str = "", link: str = "") -> None:
    for admin in admin_users():
        notify(admin, kind=kind, title=title, body=body, link=link)
