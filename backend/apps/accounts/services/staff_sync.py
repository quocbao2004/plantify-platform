from apps.accounts.constants.choices import STAFF_ROLES, UserRole
from apps.accounts.models import Staff, User


DEFAULT_DEPARTMENT_BY_ROLE = {
    UserRole.DELIVERY: "Giao nhận",
    UserRole.WARRANTY: "Bảo hành & Chăm sóc",
    UserRole.STAFF: "Chăm sóc & Vận hành",
    UserRole.ADMIN: "Quản lý",
}

DEFAULT_POSITION_BY_ROLE = {
    UserRole.DELIVERY: "Nhân viên giao hàng",
    UserRole.WARRANTY: "Nhân viên bảo hành",
    UserRole.STAFF: "Nhân viên chăm sóc",
    UserRole.ADMIN: "Quản trị viên",
}


def sync_staff_profile_for_user(user: User) -> Staff | None:
    """
    Ensure internal staff roles always have an active Staff profile, and deactivate
    availability when a user is downgraded to CUSTOMER or disabled.
    """
    if user.role in STAFF_ROLES and user.is_active:
        staff, created = Staff.objects.get_or_create(
            user=user,
            defaults={
                "staff_code": f"NV-{str(user.id)[:8].upper()}",
                "department": DEFAULT_DEPARTMENT_BY_ROLE.get(user.role, "Vận hành"),
                "position": DEFAULT_POSITION_BY_ROLE.get(user.role, user.role),
                "is_available": True,
            },
        )
        if not created and not staff.is_available:
            # Keep existing position/department; do not force re-enable if admin disabled manually
            return staff
        return staff

    Staff.objects.filter(user=user, is_available=True).update(is_available=False)
    return None
