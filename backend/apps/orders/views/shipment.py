from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import generics, permissions, serializers as drf_serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.accounts.models import User, Staff
from apps.accounts.constants.choices import STAFF_ROLES, UserRole
from apps.accounts.permissions.admin import IsAdminOnly
from apps.accounts.services.staff_sync import sync_staff_profile_for_user
from apps.orders.models import PurchaseOrder
from apps.notifications import messages as notification_messages
from apps.notifications.services import notify_admins
from apps.rentals.models.ship_plants import ShipPlants
from apps.rentals.permissions.contracts import IsAssignedStaffOrAdmin
from apps.rentals.constants.handover import USE_HANDOVER_ERROR
from apps.rentals.serializers.rentals import SHIP_PLANTS_PREFETCH, SHIP_PLANTS_SELECT, ShipPlantsSerializer
from apps.rentals.constants.damage import USE_REPLACEMENT_ERROR
from apps.rentals.services.damage import is_rental_replacement
from apps.rentals.services.handover import is_rental_delivery
from apps.rentals.constants.returns import USE_RECALL_ERROR
from apps.orders.constants.shipping import (
    SHIPMENT_NOT_ACCEPTABLE_ERROR,
    SHIPMENT_NOT_ACCEPTED_ERROR,
    SHIPMENT_NOT_YOURS_ERROR,
    SHIPMENT_TOO_EARLY_ERROR,
)
from apps.rentals.services.returns import is_rental_return
from config.exceptions import ConflictError


class ShipmentListCreateView(generics.ListCreateAPIView):
    """
    Unified shipping dispatch view:
    Queries ShipPlants for both direct purchases and rental contract shipments.
    """
    serializer_class = ShipPlantsSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff or user.role == UserRole.ADMIN:
            from apps.orders.services.shipment import sync_delivering_purchase_orders

            sync_delivering_purchase_orders()

        queryset = (
            ShipPlants.objects.all()
            .select_related(*SHIP_PLANTS_SELECT)
            .prefetch_related(*SHIP_PLANTS_PREFETCH)
        )

        # If normal shipper/staff is logged in, show only their assigned shipments
        if not (user.is_staff or user.role == UserRole.ADMIN):
            queryset = queryset.filter(staff__user=user)

        # Search filter
        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(ship_code__icontains=search)
                | Q(purchase_order__order_code__icontains=search)
                | Q(rental_contract__contract_code__icontains=search)
                | Q(rental_contract__rental_order__order_code__icontains=search)
                | Q(recipient_name__icontains=search)
                | Q(recipient_phone__icontains=search)
                | Q(delivery_address__icontains=search)
                | Q(staff__user__full_name__icontains=search)
                | Q(staff__user__phone__icontains=search)
            )

        # Status filter (support both ShipPlants.ShipStatus and frontend tab/filter aliases)
        status_param = self.request.query_params.get("status", "").strip().upper()
        if status_param and status_param != "ALL":
            status_alias_map = {
                "UNASSIGNED": [ShipPlants.ShipStatus.PENDING],
                "PENDING": [ShipPlants.ShipStatus.PENDING],
                "ASSIGNED": [ShipPlants.ShipStatus.ASSIGNED],
                "DELIVERING": [ShipPlants.ShipStatus.ASSIGNED, ShipPlants.ShipStatus.SHIPPING],
                "SHIPPING": [ShipPlants.ShipStatus.SHIPPING],
                "DELIVERED_PENDING_CONFIRM": [ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM],
                "COMPLETED": [ShipPlants.ShipStatus.DELIVERED],
                "DELIVERED": [ShipPlants.ShipStatus.DELIVERED],
                "FAILED": [ShipPlants.ShipStatus.CANCELLED],
                "CANCELLED": [ShipPlants.ShipStatus.CANCELLED],
            }
            mapped_statuses = status_alias_map.get(status_param, [status_param])
            queryset = queryset.filter(status__in=mapped_statuses)

        # Staff/Shipper filter
        staff_id = self.request.query_params.get("shipper", "").strip()
        if staff_id and staff_id != "ALL":
            queryset = queryset.filter(Q(staff_id=staff_id) | Q(staff__user_id=staff_id))

        # Ordering
        ordering = self.request.query_params.get("ordering", "-created_at")
        if ordering:
            queryset = queryset.order_by(ordering)

        return queryset

    def perform_create(self, serializer):
        shipment = serializer.save()
        if shipment.purchase_order and shipment.status in [ShipPlants.ShipStatus.ASSIGNED, ShipPlants.ShipStatus.SHIPPING]:
            if shipment.purchase_order.status != PurchaseOrder.OrderStatus.DELIVERING:
                shipment.purchase_order.status = PurchaseOrder.OrderStatus.DELIVERING
                shipment.purchase_order.save(update_fields=["status", "updated_at"])


class ShipmentDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    Retrieve and update ShipPlants:
    Admin assigns staff, reviews proof of delivery, and confirms completion.
    """
    serializer_class = ShipPlantsSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        queryset = (
            ShipPlants.objects.all()
            .select_related(*SHIP_PLANTS_SELECT)
            .prefetch_related(*SHIP_PLANTS_PREFETCH)
        )
        if not (user.is_staff or user.role == UserRole.ADMIN):
            return queryset.filter(staff__user=user)
        return queryset

    def perform_update(self, serializer):
        instance = serializer.instance
        old_status = instance.status
        old_staff = instance.staff

        validated_data = serializer.validated_data
        new_status = validated_data.get("status", old_status)
        new_staff = validated_data.get("staff", old_staff)

        # Giao cây thuê chỉ hoàn tất khi khách xác nhận biên bản bàn giao.
        delivered = (ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM, ShipPlants.ShipStatus.DELIVERED)
        if is_rental_delivery(instance) and new_status != old_status and new_status in delivered:
            raise ConflictError(USE_HANDOVER_ERROR)
        if is_rental_replacement(instance) and new_status != old_status and new_status in delivered:
            raise ConflictError(USE_REPLACEMENT_ERROR)
        if is_rental_return(instance) and new_status != old_status and new_status in delivered:
            raise ConflictError(USE_RECALL_ERROR)

        # Auto timestamps
        if new_staff and new_staff != old_staff:
            serializer.validated_data["assigned_at"] = timezone.now()
            if not instance.scheduled_date:
                serializer.validated_data["scheduled_date"] = timezone.now()

        if new_status == ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM and not instance.delivered_date:
            serializer.validated_data["delivered_date"] = timezone.now()

        if new_status == ShipPlants.ShipStatus.DELIVERED and not instance.confirmed_date:
            serializer.validated_data["confirmed_date"] = timezone.now()

        shipment = serializer.save()
        if new_staff and new_staff != old_staff:
            new_staff.last_assigned_at = timezone.now()
            new_staff.save(update_fields=["last_assigned_at", "updated_at"])

        # Sync purchase order status if linked
        if shipment.purchase_order:
            order = shipment.purchase_order
            if shipment.status in [ShipPlants.ShipStatus.ASSIGNED, ShipPlants.ShipStatus.SHIPPING]:
                if order.status != PurchaseOrder.OrderStatus.DELIVERING:
                    order.status = PurchaseOrder.OrderStatus.DELIVERING
                    order.save(update_fields=["status", "updated_at"])
            elif shipment.status == ShipPlants.ShipStatus.DELIVERED:
                from apps.payments.models import Transaction

                if order.status != PurchaseOrder.OrderStatus.COMPLETED:
                    order.status = PurchaseOrder.OrderStatus.COMPLETED
                    order.save(update_fields=["status", "updated_at"])
                order.transactions.filter(
                    transaction_type=Transaction.TransactionType.PURCHASE,
                    payment_method=Transaction.PaymentMethod.CASH,
                ).exclude(status=Transaction.TransactionStatus.SUCCESS).update(
                    status=Transaction.TransactionStatus.SUCCESS
                )


class ShipperListView(APIView):
    """
    List active delivery personnel (role=DELIVERY) available for shipment assignment.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        missing_delivery_users = User.objects.filter(
            is_active=True,
            role=UserRole.DELIVERY,
            staff_profile__isnull=True,
        )
        for u in missing_delivery_users:
            sync_staff_profile_for_user(u)

        staff_qs = (
            Staff.objects.filter(
                is_available=True,
                user__is_active=True,
                user__role=UserRole.DELIVERY,
            )
            .select_related("user")
            .order_by("user__full_name")
        )
        data = [
            {
                "id": s.id,
                "user_id": s.user.id,
                "full_name": s.user.full_name,
                "email": s.user.email,
                "phone": s.user.phone or "",
                "role": s.position or s.user.get_role_display(),
                "user_role": s.user.role,
                "staff_code": s.staff_code,
            }
            for s in staff_qs
        ]

        return Response({"success": True, "data": data})


class _ShipmentAutoAssignInputSerializer(drf_serializers.Serializer):
    shipment_ids = drf_serializers.ListField(
        child=drf_serializers.UUIDField(),
        required=False,
        default=list,
    )
    force = drf_serializers.BooleanField(required=False, default=False)


class _ShipmentPODInputSerializer(drf_serializers.Serializer):
    proof_image = drf_serializers.CharField(required=False, allow_blank=True, default="")
    cod_collected = drf_serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        required=False,
        min_value=0,
    )
    shipper_notes = drf_serializers.CharField(required=False, allow_blank=True, default="")


class ShipmentAutoAssignView(APIView):
    """
    Admin endpoint to automatically assign pending ShipPlants records to available delivery staff.
    """
    permission_classes = [IsAdminOnly]

    def post(self, request):
        serializer = _ShipmentAutoAssignInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        shipment_ids = serializer.validated_data.get("shipment_ids") or []
        force = serializer.validated_data.get("force", False)

        from apps.orders.services.shipment import sync_delivering_purchase_orders
        from apps.rentals.services.task_assignment import auto_assign_shipment

        sync_delivering_purchase_orders()

        queryset = ShipPlants.objects.all()
        if shipment_ids:
            queryset = queryset.filter(pk__in=shipment_ids)
        else:
            queryset = queryset.filter(status=ShipPlants.ShipStatus.PENDING, staff__isnull=True)

        target_ids = list(queryset.order_by("scheduled_date", "created_at").values_list("id", flat=True))
        assigned_shipments = []
        skipped_count = 0

        for sid in target_ids:
            result = auto_assign_shipment(sid, force=force)
            if result is not None and result.staff_id is not None:
                assigned_shipments.append(result)
            else:
                skipped_count += 1

        return Response(
            {
                "success": True,
                "processed_count": len(target_ids),
                "assigned_count": len(assigned_shipments),
                "skipped_count": skipped_count,
                "data": ShipPlantsSerializer(assigned_shipments, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


def _conflict(message):
    return Response({"error": {"message": message}}, status=status.HTTP_409_CONFLICT)


class ShipmentAcceptView(APIView):
    """The assigned staff member takes the shipment ("Nhận đơn") before starting it."""
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        shipment = generics.get_object_or_404(
            ShipPlants.objects.select_for_update(of=("self",)).select_related("staff__user"), pk=pk
        )
        # Chỉ chính người được phân công mới nhận đơn, quản lý không nhận thay.
        if not shipment.staff_id or shipment.staff.user_id != request.user.id:
            return Response(
                {"error": {"message": SHIPMENT_NOT_YOURS_ERROR}}, status=status.HTTP_403_FORBIDDEN
            )
        if shipment.status != ShipPlants.ShipStatus.ASSIGNED:
            return _conflict(SHIPMENT_NOT_ACCEPTABLE_ERROR)
        if not shipment.is_accepted:
            shipment.accepted_by = shipment.staff
            shipment.accepted_at = timezone.now()
            shipment.save(update_fields=["accepted_by", "accepted_at", "updated_at"])
            notify_admins(
                kind="SHIPMENT_ACCEPTED",
                title=notification_messages.SHIPMENT_ACCEPTED(
                    name=shipment.staff.user.full_name, code=shipment.ship_code,
                ),
                link="/admin/shipping",
            )
        return Response({"success": True, "data": ShipPlantsSerializer(shipment).data})


class ShipmentStartDeliveryView(APIView):
    """Assigned delivery staff marks shipment as SHIPPING."""
    permission_classes = [permissions.IsAuthenticated, IsAssignedStaffOrAdmin]

    @transaction.atomic
    def post(self, request, pk):
        shipment = generics.get_object_or_404(
            ShipPlants.objects.select_for_update(of=("self",)).select_related("staff__user", "purchase_order"),
            pk=pk,
        )
        self.check_object_permissions(request, shipment)

        if shipment.status not in (ShipPlants.ShipStatus.PENDING, ShipPlants.ShipStatus.ASSIGNED):
            return _conflict("Vận đơn không ở trạng thái có thể bắt đầu giao.")
        if shipment.staff_id and not shipment.is_accepted:
            return _conflict(SHIPMENT_NOT_ACCEPTED_ERROR)
        if shipment.scheduled_date:
            scheduled_day = timezone.localdate(shipment.scheduled_date)
            early_delivery = (
                request.data.get("early") is True
                and shipment.ship_type in (ShipPlants.ShipType.DELIVERY, ShipPlants.ShipType.PURCHASE)
            )
            if scheduled_day > timezone.localdate() and not early_delivery:
                return _conflict(SHIPMENT_TOO_EARLY_ERROR.format(date=scheduled_day.strftime("%d/%m/%Y")))

        shipment.status = ShipPlants.ShipStatus.SHIPPING
        shipment.save(update_fields=["status", "updated_at"])
        if shipment.purchase_order and shipment.purchase_order.status != PurchaseOrder.OrderStatus.DELIVERING:
            shipment.purchase_order.status = PurchaseOrder.OrderStatus.DELIVERING
            shipment.purchase_order.save(update_fields=["status", "updated_at"])

        return Response({"success": True, "data": ShipPlantsSerializer(shipment).data})


class ShipmentSubmitPODView(APIView):
    """Assigned delivery staff submits proof of delivery (POD) for Admin confirmation."""
    permission_classes = [permissions.IsAuthenticated, IsAssignedStaffOrAdmin]

    @transaction.atomic
    def post(self, request, pk):
        shipment = generics.get_object_or_404(
            ShipPlants.objects.select_for_update(of=("self",)).select_related("staff__user", "purchase_order"),
            pk=pk,
        )
        self.check_object_permissions(request, shipment)

        if is_rental_delivery(shipment):
            return Response({"error": {"message": USE_HANDOVER_ERROR}}, status=status.HTTP_409_CONFLICT)
        if is_rental_replacement(shipment):
            return Response({"error": {"message": USE_REPLACEMENT_ERROR}}, status=status.HTTP_409_CONFLICT)
        if is_rental_return(shipment):
            return Response({"error": {"message": USE_RECALL_ERROR}}, status=status.HTTP_409_CONFLICT)
        if shipment.status not in (ShipPlants.ShipStatus.ASSIGNED, ShipPlants.ShipStatus.SHIPPING):
            return Response(
                {"error": {"message": "Vận đơn không ở trạng thái có thể nộp bằng chứng giao hàng."}},
                status=status.HTTP_409_CONFLICT,
            )

        input_ser = _ShipmentPODInputSerializer(data=request.data)
        input_ser.is_valid(raise_exception=True)
        validated = input_ser.validated_data
        if not shipment.cod_amount and validated.get("cod_collected"):
            return Response(
                {"error": {"message": "Khách đã thanh toán trước, không được thu thêm tiền khi giao."}},
                status=status.HTTP_400_BAD_REQUEST,
            )

        shipment.status = ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM
        shipment.delivered_date = timezone.now()
        if "proof_image" in validated:
            shipment.proof_image = validated["proof_image"]
        if "cod_collected" in validated:
            shipment.cod_collected = validated["cod_collected"]
        if "shipper_notes" in validated:
            shipment.shipper_notes = validated["shipper_notes"]
        shipment.save(
            update_fields=[
                "status",
                "delivered_date",
                "proof_image",
                "cod_collected",
                "shipper_notes",
                "updated_at",
            ]
        )

        return Response({"success": True, "data": ShipPlantsSerializer(shipment).data})
