from rest_framework.permissions import BasePermission, SAFE_METHODS
from apps.accounts.constants.choices import STAFF_ROLES


class IsStaffOrReadOnly(BasePermission):
    """Allows read access for anyone; write/edit access only for staff/operational roles."""

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and (user.is_staff or user.role in STAFF_ROLES)
        )
