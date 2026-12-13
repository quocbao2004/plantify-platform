import re
from datetime import date
from rest_framework import generics, status
from rest_framework.response import Response
from django.db.models import Q
from django.utils import timezone
from apps.accounts.models import Staff, User
from apps.accounts.serializers.staff import StaffSerializer
from apps.accounts.serializers.user import AdminCreateUserSerializer, UserSerializer
from apps.accounts.services.admin_create_user import admin_create_user
from apps.accounts.services.staff_sync import sync_staff_profile_for_user
from apps.accounts.constants import (
    UserRole,
    STAFF_ROLES_GROUP,
    STAFF_ROLES,
    PHONE_REGEX,
    PHONE_REQUIRED_ERROR,
    PHONE_INVALID_ERROR,
    PHONE_ALREADY_EXISTS_ERROR,
)
from apps.accounts.permissions.admin import IsAdminOnly



class AdminUserListView(generics.ListCreateAPIView):
    """
    Admin-only endpoint to list, search, and create customer/staff user accounts.
    Supports filtering by search query (name, email, phone), role, and active status.
    """
    serializer_class = UserSerializer
    permission_classes = [IsAdminOnly]

    def create(self, request, *args, **kwargs):
        input_serializer = AdminCreateUserSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)
        user = admin_create_user(**input_serializer.validated_data)
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)

    def get_queryset(self):
        queryset = User.objects.all().order_by("-date_joined")

        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(full_name__icontains=search)
                | Q(email__icontains=search)
                | Q(phone__icontains=search)
            )

        role = self.request.query_params.get("role", "").strip()
        if role:
            if role in (STAFF_ROLES_GROUP, "STAFF_ALL"):
                queryset = queryset.filter(role__in=STAFF_ROLES)
            else:
                queryset = queryset.filter(role=role)

        is_active = self.request.query_params.get("is_active", "").strip()
        if is_active.lower() in ("true", "1"):
            queryset = queryset.filter(is_active=True)
        elif is_active.lower() in ("false", "0"):
            queryset = queryset.filter(is_active=False)

        return queryset


class AdminUserDetailView(generics.RetrieveUpdateAPIView):
    """
    Admin-only endpoint to view and update user account details (status, role, name, phone).
    """
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [IsAdminOnly]
    lookup_field = "id"

    def patch(self, request, *args, **kwargs):
        instance = self.get_object()

        # Update full_name if provided
        if "full_name" in request.data:
            clean_name = str(request.data["full_name"]).strip()
            if clean_name:
                instance.full_name = clean_name

        # Update phone if provided with validation against duplicate and format
        if "phone" in request.data:
            val = request.data.get("phone")
            if val is None or not str(val).strip():
                instance.phone = None
            else:
                clean_phone = str(val).strip()
                if not re.match(PHONE_REGEX, clean_phone):
                    return Response(
                        {"error": {"details": {"phone": [PHONE_INVALID_ERROR]}}},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if User.objects.filter(phone=clean_phone).exclude(id=instance.id).exists():
                    return Response(
                        {"error": {"details": {"phone": [PHONE_ALREADY_EXISTS_ERROR]}}},
                        status=status.HTTP_409_CONFLICT,
                    )
                instance.phone = clean_phone

        # Update role if provided
        if "role" in request.data:
            new_role = request.data["role"]
            if new_role in UserRole.values:
                instance.role = new_role
                instance.is_staff = (new_role != UserRole.CUSTOMER)
                if new_role == UserRole.ADMIN:
                    instance.is_superuser = True
                elif instance.is_superuser and new_role != UserRole.ADMIN:
                    instance.is_superuser = False

        # Update is_active status if provided
        if "is_active" in request.data:
            instance.is_active = bool(request.data["is_active"])

        instance.save()
        sync_staff_profile_for_user(instance)
        return Response(UserSerializer(instance).data, status=status.HTTP_200_OK)


class AdminStaffListView(generics.ListAPIView):
    """
    Admin-only endpoint to list Staff profiles with daily workload summary.
    """
    serializer_class = StaffSerializer
    permission_classes = [IsAdminOnly]

    def get_queryset(self):
        # Ensure all active staff-role users have a Staff profile row
        missing_users = User.objects.filter(
            is_active=True,
            role__in=STAFF_ROLES,
            staff_profile__isnull=True,
        )
        for u in missing_users:
            sync_staff_profile_for_user(u)

        queryset = Staff.objects.select_related("user").order_by("user__full_name")
        role = self.request.query_params.get("role", "").strip().upper()
        if role and role != "ALL":
            queryset = queryset.filter(user__role=role)

        is_available = self.request.query_params.get("is_available", "").strip().lower()
        if is_available in ("true", "1"):
            queryset = queryset.filter(is_available=True)
        elif is_available in ("false", "0"):
            queryset = queryset.filter(is_available=False)

        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(staff_code__icontains=search)
                | Q(user__full_name__icontains=search)
                | Q(user__email__icontains=search)
                | Q(user__phone__icontains=search)
                | Q(department__icontains=search)
            )
        return queryset

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        staff_list = list(queryset)
        from apps.rentals.services.task_assignment import _count_staff_loads

        today: date = timezone.localdate()
        daily_loads, total_loads = _count_staff_loads([s.id for s in staff_list], today)

        serializer = self.get_serializer(staff_list, many=True)
        enriched = []
        for item, staff_obj in zip(serializer.data, staff_list):
            enriched.append({
                **item,
                "active_tasks_today": daily_loads.get(staff_obj.id, 0),
                "total_open_tasks": total_loads.get(staff_obj.id, 0),
            })
        return Response({"success": True, "data": enriched})


class AdminStaffDetailView(generics.RetrieveUpdateAPIView):
    """
    Admin-only endpoint to configure a Staff member's availability, capacity, and service areas.
    """
    queryset = Staff.objects.select_related("user")
    serializer_class = StaffSerializer
    permission_classes = [IsAdminOnly]
    lookup_field = "id"
