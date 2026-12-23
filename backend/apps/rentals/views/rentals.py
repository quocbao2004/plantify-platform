from datetime import timedelta
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.constants.choices import STAFF_ROLES, UserRole
from apps.accounts.models import Staff
from apps.accounts.permissions.admin import IsAdminOnly
from apps.accounts.services.staff_sync import sync_staff_profile_for_user
from apps.rentals.models import (
    MaintenanceTask,
    RentalContract,
    RentalOrder,
    ShipPlants,
)
from apps.rentals.permissions import (
    IsAssignedStaffOrAdmin,
    IsOwnerOfRentalContract,
    IsRentalAdmin,
    IsStaffMember,
)
from apps.rentals.serializers import (
    AdminRentalContractListSerializer,
    AdminRentalContractSerializer,
    AdminRentalOrderDetailSerializer,
    AdminRentalOrderSerializer,
    AutoAssignTasksInputSerializer,
    CheckPlantInputSerializer,
    CompleteMaintenanceTaskInputSerializer,
    CustomerRentalOrderSerializer,
    DisputeCareReportInputSerializer,
    MaintenanceTaskSerializer,
    RentalContractSerializer,
    RentalRequestSerializer,
    ReportPlantIssueInputSerializer,
    RescheduleMaintenanceTaskInputSerializer,
    ShipPlantsSerializer,
)
from apps.rentals.services import (
    auto_assign_maintenance_task,
    auto_assign_pending_workloads,
    generate_maintenance_schedule,
)
from apps.rentals.services.care_reports import (
    auto_confirm_care_reports,
    confirm_care_report,
    dispute_care_report,
    report_weak_plant,
)
from apps.rentals.services.care_visits import complete_care_visit, ensure_care_day, record_plant_check
from apps.rentals.services.contracts import CONTRACTABLE_ORDER_STATUSES, delete_draft_contract
from apps.rentals.services.invoices import ensure_care_allowed
from apps.rentals.services.rental_requests import submit_request
from apps.rentals.services.staff_report import PERIOD_TODAY, PERIODS as REPORT_PERIODS, staff_work_report
from apps.rentals.views.signing import ExpireOverdueOrdersMixin
from apps.rentals.serializers.rentals import SHIP_PLANTS_PREFETCH, SHIP_PLANTS_SELECT


# Cây tại nhà khách và kết quả từng cây của mỗi lượt chăm sóc.
CARE_TASK_PREFETCH = (
    "rental_contract__rental_order__details__plant_detail__plant",
    "rental_contract__rental_order__assets__asset",
    "rental_contract__rental_order__assets__detail__plant_detail__plant",
    "items__asset",
)


def _is_admin_user(user) -> bool:
    return bool(user and user.is_authenticated and (user.is_superuser or user.role == UserRole.ADMIN))


def _rental_orders():
    return RentalOrder.objects.select_related("user", "contract").prefetch_related(
        "details__plant_detail__plant",
        "details__plant_detail__media",
        "contract__transactions",
        "handovers__created_by",
        "contract__extensions",
        "contract__invoices",
        "contract__ship_tasks__events",
    )


def _customer_rental_orders(user):
    return _rental_orders().filter(user=user)


class RentalOrderListCreateView(ExpireOverdueOrdersMixin, generics.ListCreateAPIView):
    """Admins see every order; with ?mine=true, and for everyone else, only their own."""

    permission_classes = [permissions.IsAuthenticated]
    # ?status=PAID hoặc ?status__in=PREPARED,HANDOVER (tab đơn hàng của khách gom nhiều trạng thái).
    filterset_fields = {"status": ["exact", "in"]}
    search_fields = [
        "order_code",
        "recipient_name",
        "recipient_phone",
        "user__email",
        "user__full_name",
        "lessee_info__name",
    ]

    def _for_admin(self):
        is_mine = self.request.query_params.get("mine", "").strip().lower() in ("true", "1")
        return _is_admin_user(self.request.user) and not is_mine

    def get_serializer_class(self):
        if self.request.method == "POST":
            return RentalRequestSerializer
        return AdminRentalOrderSerializer if self._for_admin() else CustomerRentalOrderSerializer

    def get_queryset(self):
        if not self._for_admin():
            return _customer_rental_orders(self.request.user)
        base = _rental_orders()
        if self.request.query_params.get("without_contract", "").strip().lower() in ("true", "1"):
            base = base.filter(contract__isnull=True, status__in=CONTRACTABLE_ORDER_STATUSES)
        return base

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = submit_request(request.user, serializer.validated_data)
        order = _customer_rental_orders(request.user).get(pk=order.pk)
        return Response(CustomerRentalOrderSerializer(order).data, status=status.HTTP_201_CREATED)


class RentalOrderDetailView(ExpireOverdueOrdersMixin, generics.RetrieveAPIView):
    """Read only: amounts and status change through quotes, contracts and cancellation."""

    permission_classes = [permissions.IsAuthenticated]

    def get_serializer_class(self):
        if _is_admin_user(self.request.user):
            return AdminRentalOrderDetailSerializer
        return CustomerRentalOrderSerializer

    def get_queryset(self):
        user = self.request.user
        if _is_admin_user(user):
            return _rental_orders()
        return _customer_rental_orders(user)


def _visible_contracts(user):
    if _is_admin_user(user):
        return RentalContract.objects.select_related("rental_order__user")
    return RentalContract.objects.select_related("rental_order__user").prefetch_related(
        "maintenance_tasks__staff__user",
        "maintenance_tasks__items__asset",
        "rental_order__details__plant_detail__plant",
        "rental_order__assets__asset",
        "rental_order__assets__detail__plant_detail__plant",
        "ship_tasks__staff__user",
        "ship_tasks__damage_report__asset__plant_detail__plant",
        "ship_tasks__damage_report__replacement_asset",
    )


class RentalContractListCreateView(ExpireOverdueOrdersMixin, generics.ListCreateAPIView):
    filterset_fields = ["status"]
    search_fields = [
        "contract_code",
        "rental_order__order_code",
        "rental_order__recipient_name",
        "rental_order__recipient_phone",
    ]

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        return [IsRentalAdmin()]

    def get_serializer_class(self):
        if self.request.method == "POST":
            return AdminRentalContractSerializer
        if _is_admin_user(self.request.user):
            return AdminRentalContractListSerializer
        return RentalContractSerializer

    def get_queryset(self):
        user = self.request.user
        base = _visible_contracts(user)
        if _is_admin_user(user):
            return base
        if user.role in STAFF_ROLES:
            return base.filter(
                Q(maintenance_tasks__staff__user=user) | Q(ship_tasks__staff__user=user)
            ).distinct()
        return base.filter(rental_order__user=user)


class RentalContractDetailView(ExpireOverdueOrdersMixin, generics.RetrieveUpdateDestroyAPIView):
    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated(), IsOwnerOfRentalContract()]
        return [IsRentalAdmin()]

    def get_serializer_class(self):
        if _is_admin_user(self.request.user):
            return AdminRentalContractSerializer
        return RentalContractSerializer

    def get_queryset(self):
        user = self.request.user
        base = _visible_contracts(user)
        if _is_admin_user(user):
            return base
        return base.filter(rental_order__user=user)

    def perform_destroy(self, instance):
        delete_draft_contract(instance)


class MaintenanceTaskListCreateView(generics.ListCreateAPIView):
    serializer_class = MaintenanceTaskSerializer

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        return [IsAdminOnly()]

    def get_queryset(self):
        user = self.request.user
        queryset = MaintenanceTask.objects.select_related(
            "rental_contract__rental_order",
            "staff__user",
        ).prefetch_related(*CARE_TASK_PREFETCH)

        if not _is_admin_user(user):
            if user.role in STAFF_ROLES:
                queryset = queryset.filter(staff__user=user)
            else:
                queryset = queryset.filter(rental_contract__rental_order__user=user)

        params = self.request.query_params
        status_param = params.get("status", "").strip().upper()
        if status_param and status_param != "ALL":
            queryset = queryset.filter(status=status_param)

        task_type = params.get("task_type", "").strip().upper()
        if task_type and task_type != "ALL":
            queryset = queryset.filter(task_type=task_type)

        staff_param = params.get("staff", "").strip()
        if staff_param and staff_param != "ALL":
            if staff_param == "UNASSIGNED":
                queryset = queryset.filter(staff__isnull=True)
            else:
                queryset = queryset.filter(Q(staff_id=staff_param) | Q(staff__user_id=staff_param))

        if params.get("unassigned", "").strip().lower() in ("true", "1"):
            queryset = queryset.filter(staff__isnull=True)

        search = params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(task_code__icontains=search)
                | Q(title__icontains=search)
                | Q(rental_contract__contract_code__icontains=search)
                | Q(rental_contract__rental_order__recipient_name__icontains=search)
                | Q(rental_contract__rental_order__recipient_phone__icontains=search)
                | Q(rental_contract__rental_order__delivery_address__icontains=search)
                | Q(staff__user__full_name__icontains=search)
            )

        date_from = parse_date(params.get("date_from", "").strip())
        if date_from is not None:
            queryset = queryset.filter(scheduled_date__date__gte=date_from)

        date_to = parse_date(params.get("date_to", "").strip())
        if date_to is not None:
            queryset = queryset.filter(scheduled_date__date__lte=date_to)

        return queryset.order_by("scheduled_date")

    def perform_create(self, serializer):
        task = serializer.save()
        if task.staff_id:
            task.assigned_at = timezone.now()
            task.save(update_fields=["assigned_at", "updated_at"])
        else:
            auto_assign_maintenance_task(task.pk)


class MaintenanceTaskDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = MaintenanceTaskSerializer

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        return [IsAdminOnly()]

    def get_queryset(self):
        user = self.request.user
        base = MaintenanceTask.objects.select_related(
            "rental_contract__rental_order",
            "staff__user",
        ).prefetch_related(*CARE_TASK_PREFETCH)
        if _is_admin_user(user):
            return base
        if user.role in STAFF_ROLES:
            return base.filter(staff__user=user)
        return base.filter(rental_contract__rental_order__user=user)

    def perform_update(self, serializer):
        old_staff_id = serializer.instance.staff_id
        task = serializer.save()
        if task.staff_id and task.staff_id != old_staff_id:
            now = timezone.now()
            task.assigned_at = now
            task.save(update_fields=["assigned_at", "updated_at"])
            task.staff.last_assigned_at = now
            task.staff.save(update_fields=["last_assigned_at", "updated_at"])


class ShipPlantsListCreateView(generics.ListCreateAPIView):
    serializer_class = ShipPlantsSerializer

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        return [IsAdminOnly()]

    def get_queryset(self):
        user = self.request.user
        base = ShipPlants.objects.select_related(*SHIP_PLANTS_SELECT).prefetch_related(*SHIP_PLANTS_PREFETCH)
        if _is_admin_user(user):
            return base
        if user.role in STAFF_ROLES:
            return base.filter(staff__user=user)
        return base.filter(
            Q(rental_contract__rental_order__user=user) | Q(purchase_order__user=user)
        )


class ShipPlantsDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ShipPlantsSerializer

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.IsAuthenticated()]
        return [IsAdminOnly()]

    def get_queryset(self):
        user = self.request.user
        base = ShipPlants.objects.select_related(*SHIP_PLANTS_SELECT).prefetch_related(*SHIP_PLANTS_PREFETCH)
        if _is_admin_user(user):
            return base
        if user.role in STAFF_ROLES:
            return base.filter(staff__user=user)
        return base.filter(
            Q(rental_contract__rental_order__user=user) | Q(purchase_order__user=user)
        )


class RentalContractGenerateScheduleView(APIView):
    """Admin triggers automatic maintenance schedule generation for a contract."""
    permission_classes = [IsAdminOnly]

    def post(self, request, pk):
        contract = generics.get_object_or_404(
            RentalContract.objects.select_related("rental_order"),
            pk=pk,
        )
        tasks = generate_maintenance_schedule(contract)
        return Response(
            {
                "success": True,
                "generated_count": len(tasks),
                "data": MaintenanceTaskSerializer(tasks, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class RentalContractReportIssueView(APIView):
    """Contract owner or Admin reports weak/damaged plant -> creates 48h ISSUE_CHECK task & auto-assigns."""
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfRentalContract]

    def post(self, request, pk):
        contract = generics.get_object_or_404(
            RentalContract.objects.select_related("rental_order"),
            pk=pk,
        )
        self.check_object_permissions(request, contract)
        input_ser = ReportPlantIssueInputSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)

        task = report_weak_plant(
            contract,
            description=input_ser.validated_data["description"],
            scheduled_date=input_ser.validated_data.get("scheduled_date"),
        )
        return Response(
            {"success": True, "data": MaintenanceTaskSerializer(task).data},
            status=status.HTTP_201_CREATED,
        )


class RentalContractCareView(APIView):
    """The customer's care history: upcoming visits and the reports to confirm."""
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfRentalContract]

    def get(self, request, pk):
        contract = generics.get_object_or_404(RentalContract.objects.select_related("rental_order"), pk=pk)
        self.check_object_permissions(request, contract)
        auto_confirm_care_reports()
        tasks = (
            contract.maintenance_tasks.select_related("rental_contract__rental_order", "staff__user")
            .prefetch_related(*CARE_TASK_PREFETCH)
            .exclude(status=MaintenanceTask.TaskStatus.CANCELLED)
            .order_by("-scheduled_date")
        )
        return Response({"success": True, "data": MaintenanceTaskSerializer(tasks, many=True).data})


class MaintenanceTaskConfirmView(APIView):
    """The customer confirms a care report."""
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfRentalContract]

    def post(self, request, pk):
        task = generics.get_object_or_404(MaintenanceTask.objects.select_related("rental_contract__rental_order"), pk=pk)
        self.check_object_permissions(request, task)
        confirm_care_report(task)
        return Response({"success": True, "data": _care_task_data(task.pk)})


class MaintenanceTaskDisputeView(APIView):
    """The customer is not satisfied with a care visit: staff come back to check."""
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfRentalContract]

    def post(self, request, pk):
        task = generics.get_object_or_404(MaintenanceTask.objects.select_related("rental_contract__rental_order"), pk=pk)
        self.check_object_permissions(request, task)
        input_ser = DisputeCareReportInputSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        dispute_care_report(task, feedback=input_ser.validated_data["feedback"])
        return Response({"success": True, "data": _care_task_data(task.pk)})


class MaintenanceTaskAutoAssignView(APIView):
    """Admin auto-assigns unassigned maintenance tasks within horizon or specific IDs."""
    permission_classes = [IsAdminOnly]

    def post(self, request):
        input_ser = AutoAssignTasksInputSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        task_ids = input_ser.validated_data.get("task_ids") or []
        horizon_days = input_ser.validated_data.get("horizon_days", 7)
        force = input_ser.validated_data.get("force", False)

        if task_ids:
            assigned = []
            skipped = 0
            for tid in task_ids:
                res = auto_assign_maintenance_task(tid, force=force)
                if res is not None and res.staff_id is not None:
                    assigned.append(res)
                else:
                    skipped += 1
            return Response(
                {
                    "success": True,
                    "processed_count": len(task_ids),
                    "assigned_count": len(assigned),
                    "skipped_count": skipped,
                    "data": MaintenanceTaskSerializer(assigned, many=True).data,
                },
                status=status.HTTP_200_OK,
            )

        stats = auto_assign_pending_workloads(maintenance_horizon_days=horizon_days)
        return Response({"success": True, **stats}, status=status.HTTP_200_OK)


class MaintenanceTaskStartView(APIView):
    """Assigned staff starts a scheduled maintenance task."""
    permission_classes = [permissions.IsAuthenticated, IsAssignedStaffOrAdmin]

    @transaction.atomic
    def post(self, request, pk):
        task = generics.get_object_or_404(
            MaintenanceTask.objects.select_for_update(of=("self",)).select_related("staff__user", "rental_contract__rental_order"),
            pk=pk,
        )
        self.check_object_permissions(request, task)

        if task.status != MaintenanceTask.TaskStatus.SCHEDULED:
            return Response(
                {"error": {"message": "Nhiệm vụ không ở trạng thái Đã lên lịch."}},
                status=status.HTTP_409_CONFLICT,
            )
        ensure_care_day(task)
        ensure_care_allowed(task)

        task.status = MaintenanceTask.TaskStatus.IN_PROGRESS
        task.save(update_fields=["status", "updated_at"])
        return Response({"success": True, "data": MaintenanceTaskSerializer(task).data})


class MaintenanceTaskCheckPlantView(APIView):
    """Assigned staff scans one plant's QR and records its health, photo and notes (BR-18)."""
    permission_classes = [permissions.IsAuthenticated, IsAssignedStaffOrAdmin]

    def post(self, request, pk):
        task = generics.get_object_or_404(MaintenanceTask.objects.select_related("staff__user"), pk=pk)
        self.check_object_permissions(request, task)
        input_ser = CheckPlantInputSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        record_plant_check(task, **input_ser.validated_data)
        return Response({"success": True, "data": _care_task_data(task.pk)})


class MaintenanceTaskCompleteView(APIView):
    """Assigned staff closes the visit once every plant has been rated."""
    permission_classes = [permissions.IsAuthenticated, IsAssignedStaffOrAdmin]

    def post(self, request, pk):
        task = generics.get_object_or_404(MaintenanceTask.objects.select_related("staff__user"), pk=pk)
        self.check_object_permissions(request, task)
        input_ser = CompleteMaintenanceTaskInputSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        complete_care_visit(task, notes=input_ser.validated_data["notes"])
        return Response({"success": True, "data": _care_task_data(task.pk)})


def _care_task_data(task_id) -> dict:
    task = (
        MaintenanceTask.objects.select_related("rental_contract__rental_order", "staff__user")
        .prefetch_related(*CARE_TASK_PREFETCH)
        .get(pk=task_id)
    )
    return MaintenanceTaskSerializer(task).data


class MaintenanceTaskRescheduleView(APIView):
    """BR-26: Contract owner (max 1 time/visit within ±3 days) or Admin reschedules a care task."""
    permission_classes = [permissions.IsAuthenticated, IsOwnerOfRentalContract]

    @transaction.atomic
    def post(self, request, pk):
        task = generics.get_object_or_404(
            MaintenanceTask.objects.select_for_update(of=("self",)).select_related("rental_contract__rental_order"),
            pk=pk,
        )
        self.check_object_permissions(request, task)

        if task.status != MaintenanceTask.TaskStatus.SCHEDULED:
            return Response(
                {"error": {"message": "Chỉ có thể dời lịch nhiệm vụ đang ở trạng thái Đã lên lịch."}},
                status=status.HTTP_409_CONFLICT,
            )

        is_admin = _is_admin_user(request.user)
        if not is_admin and task.reschedule_count >= 1:
            return Response(
                {"error": {"message": "Mỗi kỳ chăm sóc chỉ được dời lịch tối đa 1 lần (BR-26)."}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        input_ser = RescheduleMaintenanceTaskInputSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        new_dt = input_ser.validated_data["scheduled_date"]
        if timezone.is_naive(new_dt):
            new_dt = timezone.make_aware(new_dt, timezone.get_current_timezone())

        if new_dt.weekday() == 6:
            return Response(
                {"error": {"message": "Không hỗ trợ lịch chăm sóc vào Chủ nhật."}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not is_admin and abs((timezone.localdate(new_dt) - timezone.localdate(task.scheduled_date)).days) > 3:
            return Response(
                {"error": {"message": "Chỉ được dời lịch trong phạm vi ±3 ngày so với lịch cũ (BR-26)."}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        task.scheduled_date = new_dt
        task.reschedule_count += 1
        reason = input_ser.validated_data.get("reason", "").strip()
        if reason:
            task.notes = f"{task.notes}\n[Dời lịch]: {reason}".strip()
        task.save(update_fields=["scheduled_date", "reschedule_count", "notes", "updated_at"])

        if not task.staff_id and new_dt <= timezone.now() + timedelta(days=7):
            auto_assign_maintenance_task(task.pk)
            task.refresh_from_db()

        return Response({"success": True, "data": MaintenanceTaskSerializer(task).data})


class StaffMyTasksView(APIView):
    """Unified daily task feed (ShipPlants + MaintenanceTask) for authenticated operational staff."""
    permission_classes = [IsStaffMember]

    def get(self, request):
        user = request.user
        try:
            staff = user.staff_profile
        except Staff.DoesNotExist:
            staff = sync_staff_profile_for_user(user)

        if staff is None:
            return Response(
                {
                    "success": True,
                    "staff": None,
                    "summary": {
                        "open_shipments": 0,
                        "pending_confirm_shipments": 0,
                        "waiting_customer_shipments": 0,
                        "open_maintenance": 0,
                    },
                    "shipments": [],
                    "maintenance_tasks": [],
                }
            )

        ship_qs = (
            ShipPlants.objects.select_related("purchase_order", "rental_contract__rental_order", "staff__user")
            .prefetch_related(
                "purchase_order__details__plant_detail__plant",
                "rental_contract__rental_order__details__plant_detail__plant",
                "rental_contract__rental_order__assets__asset",
                "rental_contract__rental_order__assets__detail__plant_detail__plant",
            )
            .filter(staff=staff)
            .exclude(status=ShipPlants.ShipStatus.CANCELLED)
            .order_by("scheduled_date", "-created_at")
        )
        maint_qs = (
            MaintenanceTask.objects.select_related("rental_contract__rental_order", "staff__user")
            .prefetch_related(*CARE_TASK_PREFETCH)
            .filter(staff=staff)
            .exclude(status=MaintenanceTask.TaskStatus.CANCELLED)
            .order_by("scheduled_date")
        )

        status_filter = request.query_params.get("status", "").strip().upper()
        if status_filter == "OPEN":
            ship_qs = ship_qs.filter(
                status__in=[
                    ShipPlants.ShipStatus.ASSIGNED,
                    ShipPlants.ShipStatus.SHIPPING,
                    ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM,
                ]
            )
            maint_qs = maint_qs.filter(
                status__in=[
                    MaintenanceTask.TaskStatus.SCHEDULED,
                    MaintenanceTask.TaskStatus.IN_PROGRESS,
                ]
            )

        shipments = list(ship_qs)
        maintenance_tasks = list(maint_qs)

        return Response(
            {
                "success": True,
                "staff": {
                    "id": str(staff.id) if staff else None,
                    "staff_code": staff.staff_code if staff else None,
                    "is_available": staff.is_available if staff else False,
                    "max_daily_tasks": staff.max_daily_tasks if staff else 8,
                    "service_areas": staff.service_areas if staff else [],
                },
                "summary": {
                    "open_shipments": sum(
                        1 for s in shipments if s.status in (ShipPlants.ShipStatus.ASSIGNED, ShipPlants.ShipStatus.SHIPPING)
                    ),
                    # Cây thuê đã bàn giao thì chờ khách xác nhận trên web, không chờ Admin duyệt POD.
                    "pending_confirm_shipments": sum(
                        1
                        for s in shipments
                        if s.status == ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM and not s.rental_contract_id
                    ),
                    "waiting_customer_shipments": sum(
                        1
                        for s in shipments
                        if s.status == ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM and s.rental_contract_id
                    ),
                    "open_maintenance": sum(
                        1
                        for m in maintenance_tasks
                        if m.status in (MaintenanceTask.TaskStatus.SCHEDULED, MaintenanceTask.TaskStatus.IN_PROGRESS)
                    ),
                },
                "shipments": ShipPlantsSerializer(shipments, many=True).data,
                "maintenance_tasks": MaintenanceTaskSerializer(maintenance_tasks, many=True).data,
            }
        )


class StaffMyReportView(APIView):
    """Work report of the signed-in staff member: finished trips and care visits in a period."""
    permission_classes = [IsStaffMember]

    def get(self, request):
        try:
            staff = request.user.staff_profile
        except Staff.DoesNotExist:
            staff = sync_staff_profile_for_user(request.user)
        period = request.query_params.get("period", PERIOD_TODAY).strip().lower()
        if period not in REPORT_PERIODS:
            period = PERIOD_TODAY
        if staff is None:
            return Response({"success": True, "data": None})
        report = staff_work_report(staff, period)
        return Response({"success": True, "data": report})


class AdminRunRentalSchedulerView(APIView):
    """Admin endpoint to trigger the daily rental scheduling & auto-assignment cycle on demand."""
    permission_classes = [IsAdminOnly]

    def get(self, request):
        """Các lượt chạy gần nhất, để quản lý biết lịch tự động có đang chạy không."""
        from apps.rentals.services.scheduler_runs import last_runs

        runs = [
            {
                "run_date": run.run_date,
                "trigger": run.trigger,
                "trigger_display": run.get_trigger_display(),
                "started_at": run.started_at,
                "finished_at": run.finished_at,
                "error": run.error,
            }
            for run in last_runs()
        ]
        return Response({"success": True, "data": runs})

    def post(self, request):
        from apps.rentals.services.scheduler_runs import run_manually

        horizon_days = int(request.data.get("horizon_days") or 7)
        horizon_days = max(1, min(90, horizon_days))
        run = run_manually(assign_horizon_days=horizon_days)
        if run.error:
            return Response(
                {"success": False, "error": {"code": "SCHEDULER_FAILED", "message": run.error}},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        return Response({"success": True, **run.result}, status=status.HTTP_200_OK)
