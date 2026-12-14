from rest_framework.permissions import BasePermission
from apps.accounts.constants.choices import STAFF_ROLES, UserRole


def is_rental_admin(user) -> bool:
    return bool(user and user.is_authenticated and (user.is_superuser or user.role == UserRole.ADMIN))


class IsRentalAdmin(BasePermission):
    """Only admins: contracts hold customers' identity numbers, so is_staff is not enough."""

    def has_permission(self, request, view):
        return is_rental_admin(request.user)


class IsStaffMember(BasePermission):
    """Allow authenticated operational staff (STAFF, DELIVERY, WARRANTY, ADMIN)."""

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and (user.is_staff or user.role in STAFF_ROLES))


class IsOwnerOfRentalContract(BasePermission):
    """Ensure user is owner of the rental order/contract/task or an Admin."""

    def has_object_permission(self, request, view, obj):
        if is_rental_admin(request.user):
            return True
        if hasattr(obj, "user"):
            return obj.user_id == request.user.id
        if hasattr(obj, "rental_order") and obj.rental_order:
            return obj.rental_order.user_id == request.user.id
        if hasattr(obj, "rental_contract") and obj.rental_contract and obj.rental_contract.rental_order:
            return obj.rental_contract.rental_order.user_id == request.user.id
        return False


class IsAssignedStaffOrAdmin(BasePermission):
    """Allow Admin or the Staff member currently assigned to the task/shipment."""

    def has_object_permission(self, request, view, obj):
        if is_rental_admin(request.user):
            return True
        return bool(obj.staff_id and obj.staff.user_id == request.user.id)
