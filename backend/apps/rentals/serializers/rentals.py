from rest_framework import serializers
from apps.rentals.models import (
    RentalContract,
    MaintenanceTask,
    MaintenanceTaskItem,
    PlantDamageReport,
    RentalOrder,
    ShipPlants,
)
from apps.rentals.constants.care import (
    DAMAGE_CAUSE_REQUIRED_ERROR,
    DAMAGE_NOTES_REQUIRED_ERROR,
    DAMAGE_SEVERITY_REQUIRED_ERROR,
)
from apps.accounts.serializers import StaffSerializer
from apps.rentals.services.asset_assignment import delivery_shipment
from apps.rentals.services.care_reports import confirm_deadline
from apps.rentals.services.task_assignment import care_staff_candidates, pick_care_staff

# Mọi thứ ShipPlantsSerializer đọc tới, để danh sách vận đơn không truy vấn lại theo từng dòng.
SHIP_PLANTS_SELECT = (
    "purchase_order",
    "rental_contract__rental_order",
    "staff__user",
    "damage_report__asset__plant_detail__plant",
    "damage_report__replacement_asset",
)
SHIP_PLANTS_PREFETCH = (
    "purchase_order__details__plant_detail__plant",
    "rental_contract__rental_order__details__plant_detail__plant",
    "rental_contract__rental_order__assets__asset",
    "rental_contract__rental_order__assets__detail__plant_detail__plant",
)


def _contract_ids_in(instance) -> set:
    """Hợp đồng của các lượt chăm sóc trong danh sách đang trả về (hoặc chính các hợp đồng đó)."""
    if instance is None or isinstance(instance, (MaintenanceTask, RentalContract)) or not hasattr(instance, "__iter__"):
        return set()
    ids = set()
    for item in instance:
        if isinstance(item, MaintenanceTask):
            ids.add(item.rental_contract_id)
        elif isinstance(item, RentalContract):
            ids.add(item.pk)
    return ids


class MaintenanceTaskItemSerializer(serializers.ModelSerializer):
    asset_code = serializers.CharField(source="asset.asset_code", read_only=True)
    health_status_display = serializers.CharField(source="get_health_status_display", read_only=True)

    class Meta:
        model = MaintenanceTaskItem
        fields = [
            "id",
            "asset",
            "asset_code",
            "health_status",
            "health_status_display",
            "photo",
            "notes",
            "damage_cause",
            "damage_severity",
            "updated_at",
        ]
        read_only_fields = fields


class MaintenanceTaskSerializer(serializers.ModelSerializer):
    staff_info = StaffSerializer(source="staff", read_only=True)
    staff_name = serializers.CharField(source="staff.user.full_name", read_only=True, default="")
    staff_phone = serializers.CharField(source="staff.user.phone", read_only=True, default="")
    contract_code = serializers.CharField(source="rental_contract.contract_code", read_only=True, default="")
    delivery_address = serializers.CharField(source="rental_contract.rental_order.delivery_address", read_only=True, default="")
    recipient_name = serializers.CharField(source="rental_contract.rental_order.recipient_name", read_only=True, default="")
    recipient_phone = serializers.CharField(source="rental_contract.rental_order.recipient_phone", read_only=True, default="")
    task_type_display = serializers.CharField(source="get_task_type_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    health_status_display = serializers.CharField(source="get_health_status_display", read_only=True)
    plant_names = serializers.SerializerMethodField()
    plants = serializers.SerializerMethodField()
    items = MaintenanceTaskItemSerializer(many=True, read_only=True)
    customer_status_display = serializers.CharField(source="get_customer_status_display", read_only=True)
    confirm_deadline = serializers.SerializerMethodField()
    # Người nên phụ trách chuyến chăm sóc: người đang chăm hợp đồng, chưa có thì người đã giao cây.
    suggested_staff = serializers.SerializerMethodField()

    class Meta:
        model = MaintenanceTask
        fields = [
            "id",
            "rental_contract",
            "contract_code",
            "delivery_address",
            "recipient_name",
            "recipient_phone",
            "plant_names",
            "plants",
            "items",
            "staff",
            "staff_info",
            "staff_name",
            "staff_phone",
            "task_code",
            "task_type",
            "task_type_display",
            "title",
            "scheduled_date",
            "assigned_at",
            "completed_date",
            "status",
            "status_display",
            "health_status",
            "health_status_display",
            "proof_image",
            "reschedule_count",
            "notes",
            "customer_status",
            "customer_status_display",
            "customer_feedback",
            "customer_responded_at",
            "confirm_deadline",
            "suggested_staff",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "task_code",
            "assigned_at",
            "reschedule_count",
            "customer_status",
            "customer_feedback",
            "customer_responded_at",
            "created_at",
            "updated_at",
        ]

    def get_suggested_staff(self, obj):
        staff_id = pick_care_staff(self._care_staff_candidates(obj), exclude_task_id=obj.pk)
        return str(staff_id) if staff_id else None

    def _care_staff_candidates(self, obj):
        """Nạp người phụ trách cho mọi hợp đồng trong trang một lần, thay vì 1-2 truy vấn mỗi lượt."""
        cache = self.context.setdefault("_care_staff_candidates", {})
        if obj.rental_contract_id not in cache:
            wanted = _contract_ids_in(self.root.instance) | {obj.rental_contract_id}
            cache.update(care_staff_candidates(wanted - cache.keys()))
        return cache.get(obj.rental_contract_id)

    def get_confirm_deadline(self, obj):
        deadline = confirm_deadline(obj)
        return deadline.isoformat() if deadline else None

    def get_plant_names(self, obj):
        order = getattr(obj.rental_contract, "rental_order", None)
        if not order or not hasattr(order, "details"):
            return []
        return [
            d.plant_detail.plant.name
            for d in list(order.details.all())[:5]
            if d.plant_detail and d.plant_detail.plant
        ]

    def get_plants(self, obj):
        """The plants at the customer's place that this visit has to look after."""
        order = getattr(obj.rental_contract, "rental_order", None)
        if not order:
            return []
        return [
            {
                "asset": str(link.asset_id),
                "asset_code": link.asset.asset_code,
                "plant_name": link.detail.plant_detail.plant.name,
                "size": link.detail.plant_detail.size,
            }
            for link in order.assets.all()
            if link.bought_out_at is None
        ]


class CheckPlantInputSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=255)
    health_status = serializers.ChoiceField(choices=MaintenanceTask.HealthStatus.choices)
    photo = serializers.CharField(allow_blank=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="", max_length=1000)
    damage_cause = serializers.ChoiceField(
        choices=PlantDamageReport.Cause.choices, required=False, allow_blank=True, default=""
    )
    damage_severity = serializers.ChoiceField(
        choices=PlantDamageReport.Severity.choices, required=False, allow_blank=True, default=""
    )

    def validate(self, attrs):
        if attrs["health_status"] == MaintenanceTask.HealthStatus.DAMAGED:
            errors = {}
            if not attrs["damage_cause"]:
                errors["damage_cause"] = DAMAGE_CAUSE_REQUIRED_ERROR
            if not attrs["damage_severity"]:
                errors["damage_severity"] = DAMAGE_SEVERITY_REQUIRED_ERROR
            if not attrs["notes"].strip():
                errors["notes"] = DAMAGE_NOTES_REQUIRED_ERROR
            if errors:
                raise serializers.ValidationError(errors)
        else:
            attrs["damage_cause"] = attrs["damage_severity"] = ""
        return attrs


class DisputeCareReportInputSerializer(serializers.Serializer):
    feedback = serializers.CharField(max_length=1000)


class CompleteMaintenanceTaskInputSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True, default="")


class RescheduleMaintenanceTaskInputSerializer(serializers.Serializer):
    scheduled_date = serializers.DateTimeField()
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class ReportPlantIssueInputSerializer(serializers.Serializer):
    description = serializers.CharField(min_length=5, max_length=1000)
    scheduled_date = serializers.DateTimeField(required=False, allow_null=True)


class AutoAssignTasksInputSerializer(serializers.Serializer):
    task_ids = serializers.ListField(child=serializers.UUIDField(), required=False, default=list)
    horizon_days = serializers.IntegerField(min_value=1, max_value=90, required=False, default=7)
    force = serializers.BooleanField(required=False, default=False)


class ShipPlantsSerializer(serializers.ModelSerializer):
    staff_info = StaffSerializer(source="staff", read_only=True)
    staff_name = serializers.CharField(source="staff.user.full_name", read_only=True, default="")
    staff_phone = serializers.CharField(source="staff.user.phone", read_only=True, default="")
    shipper_name = serializers.CharField(source="staff.user.full_name", read_only=True, default="")
    shipper_phone = serializers.CharField(source="staff.user.phone", read_only=True, default="")
    order_code = serializers.SerializerMethodField()
    order_total = serializers.SerializerMethodField()
    redeliver_order = serializers.SerializerMethodField()
    items_count = serializers.SerializerMethodField()
    plant_names = serializers.SerializerMethodField()
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    handover_assets = serializers.SerializerMethodField()
    replacement = serializers.SerializerMethodField()
    return_assets = serializers.SerializerMethodField()
    is_accepted = serializers.BooleanField(read_only=True)

    class Meta:
        model = ShipPlants
        fields = [
            "id",
            "purchase_order",
            "rental_contract",
            "order_code",
            "order_total",
            "redeliver_order",
            "staff",
            "staff_info",
            "staff_name",
            "staff_phone",
            "shipper_name",
            "shipper_phone",
            "ship_code",
            "ship_type",
            "status",
            "status_display",
            "scheduled_date",
            "assigned_at",
            "accepted_at",
            "is_accepted",
            "delivered_date",
            "confirmed_date",
            "reschedule_count",
            "delivery_address",
            "recipient_name",
            "recipient_phone",
            "cod_amount",
            "cod_collected",
            "proof_image",
            "shipper_notes",
            "admin_notes",
            "notes",
            "items_count",
            "plant_names",
            "handover_assets",
            "replacement",
            "return_assets",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "ship_code", "assigned_at", "accepted_at", "reschedule_count", "created_at", "updated_at"]

    def get_replacement(self, obj) -> dict | None:
        """For a plant swap: which damaged plant goes back and which one takes its place."""
        if obj.ship_type != ShipPlants.ShipType.REPLACEMENT:
            return None
        report = getattr(obj, "damage_report", None)
        if report is None:
            return None
        return {
            "report": str(report.pk),
            "old_asset_code": report.asset.asset_code,
            "new_asset_code": report.replacement_asset.asset_code if report.replacement_asset_id else "",
            "plant_name": report.asset.plant_detail.plant.name,
            "size": report.asset.plant_detail.size,
        }

    def get_return_assets(self, obj) -> list[dict]:
        """Plants the delivery staff takes back at the end of the rental; plants the customer bought stay."""
        if obj.ship_type != ShipPlants.ShipType.RETURN or not obj.rental_contract_id:
            return []
        return [
            {
                "id": str(link.asset_id),
                "asset_code": link.asset.asset_code,
                "plant_name": link.detail.plant_detail.plant.name,
                "size": link.detail.plant_detail.size,
            }
            for link in obj.rental_contract.rental_order.assets.all()
            if link.bought_out_at is None
        ]

    def get_handover_assets(self, obj) -> list[dict]:
        """Plants the delivery staff photographs at the customer's place, for rental deliveries."""
        if obj.ship_type != ShipPlants.ShipType.DELIVERY or not obj.rental_contract_id:
            return []
        return [
            {
                "id": str(link.asset_id),
                "asset_code": link.asset.asset_code,
                "plant_name": link.detail.plant_detail.plant.name,
                "size": link.detail.plant_detail.size,
            }
            for link in obj.rental_contract.rental_order.assets.all()
        ]

    def to_internal_value(self, data):
        if hasattr(data, "copy"):
            data = data.copy()
        elif isinstance(data, dict):
            data = dict(data)
        if isinstance(data, dict) and "shipper" in data and "staff" not in data:
            data["staff"] = data["shipper"]
        if isinstance(data, dict) and data.get("staff"):
            from apps.accounts.models import Staff, User
            from apps.accounts.constants.choices import UserRole

            staff_val = str(data["staff"])
            if not Staff.objects.filter(pk=staff_val).exists():
                user_obj = User.objects.filter(
                    pk=staff_val,
                    is_active=True,
                    role__in=[UserRole.DELIVERY, UserRole.ADMIN],
                ).first()
                if user_obj:
                    staff_obj, _ = Staff.objects.get_or_create(
                        user=user_obj,
                        defaults={
                            "staff_code": f"NV-{str(user_obj.id)[:8].upper()}",
                            "position": user_obj.role,
                            "is_available": True,
                        },
                    )
                    data["staff"] = str(staff_obj.id)
        return super().to_internal_value(data)

    def validate(self, attrs):
        if self.instance and "staff" in attrs and attrs["staff"] != self.instance.staff:
            if self.instance.status not in (ShipPlants.ShipStatus.PENDING, ShipPlants.ShipStatus.ASSIGNED):
                raise serializers.ValidationError({"staff": "Chỉ được phân công lại trước khi bắt đầu giao."})
        return attrs

    def update(self, instance, validated_data):
        if "staff" in validated_data and validated_data["staff"] != instance.staff:
            validated_data["accepted_by"] = None
            validated_data["accepted_at"] = None
        return super().update(instance, validated_data)

    def get_order_code(self, obj):
        if obj.purchase_order:
            return obj.purchase_order.order_code
        if obj.rental_contract:
            # Cùng mã với trang Đơn thuê để đối chiếu được; mã hợp đồng nằm trong ghi chú vận đơn.
            return obj.rental_contract.rental_order.order_code
        return ""

    def get_redeliver_order(self, obj) -> str | None:
        """Mã định danh đơn thuê cần hẹn giao lại vì chuyến này không thành; None nếu không phải làm gì."""
        if obj.ship_type != ShipPlants.ShipType.DELIVERY or obj.status != ShipPlants.ShipStatus.CANCELLED:
            return None
        order = obj.rental_contract.rental_order if obj.rental_contract else None
        if order is None or order.status != RentalOrder.RentalStatus.PREPARED or delivery_shipment(order):
            return None
        return str(order.pk)

    def get_order_total(self, obj):
        if obj.purchase_order:
            return obj.purchase_order.total_amount
        if obj.rental_contract:
            return obj.rental_contract.total_value
        return 0

    @staticmethod
    def _order_details(obj) -> list:
        # Duyệt qua .all() để dùng dữ liệu đã prefetch; .count() hay cắt [:3] trên queryset sẽ truy vấn lại.
        if obj.purchase_order:
            return list(obj.purchase_order.details.all())
        if obj.rental_contract and obj.rental_contract.rental_order:
            return list(obj.rental_contract.rental_order.details.all())
        return []

    def get_items_count(self, obj):
        return len(self._order_details(obj))

    def get_plant_names(self, obj):
        return [
            d.plant_detail.plant.name
            for d in self._order_details(obj)[:3]
            if d.plant_detail and d.plant_detail.plant
        ]


class RentalContractSerializer(serializers.ModelSerializer):
    maintenance_tasks = MaintenanceTaskSerializer(many=True, read_only=True)
    ship_tasks = ShipPlantsSerializer(many=True, read_only=True)

    class Meta:
        model = RentalContract
        fields = [
            "id",
            "rental_order",
            "contract_code",
            "signed_date",
            "start_date",
            "end_date",
            "total_value",
            "deposit_amount",
            "status",
            "terms_and_conditions",
            "contract_file_url",
            "maintenance_tasks",
            "ship_tasks",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
