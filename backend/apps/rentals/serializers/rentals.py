import uuid
from decimal import Decimal
from django.db import transaction
from rest_framework import serializers
from apps.catalog.constants.choices import PlantServiceType
from apps.catalog.models import PlantsDetail
from apps.rentals.constants.contracts import RENTAL_DEPOSIT_RATE
from apps.rentals.models import (
    ContractTemplate,
    RentalOrder,
    RentalOrderDetail,
    RentalContract,
    MaintenanceTask,
    ShipPlants,
)
from apps.rentals.services.contracts import (
    build_contract_context,
    calculate_rental_deposit_amount,
    ensure_default_contract_template,
    render_contract_html,
)
from apps.catalog.serializers import PlantsDetailSerializer
from apps.accounts.serializers import StaffSerializer


class RentalOrderDetailSerializer(serializers.ModelSerializer):
    plant_detail_info = PlantsDetailSerializer(source="plant_detail", read_only=True)

    class Meta:
        model = RentalOrderDetail
        fields = [
            "id",
            "rental_order",
            "plant_detail",
            "plant_detail_info",
            "quantity",
            "rental_price",
            "rental_duration_days",
            "total_price",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class MaintenanceTaskSerializer(serializers.ModelSerializer):
    staff_info = StaffSerializer(source="staff", read_only=True)

    class Meta:
        model = MaintenanceTask
        fields = [
            "id",
            "rental_contract",
            "staff",
            "staff_info",
            "task_code",
            "title",
            "scheduled_date",
            "completed_date",
            "status",
            "health_status",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class ShipPlantsSerializer(serializers.ModelSerializer):
    staff_info = StaffSerializer(source="staff", read_only=True)
    staff_name = serializers.CharField(source="staff.user.full_name", read_only=True, default="")
    staff_phone = serializers.CharField(source="staff.user.phone", read_only=True, default="")
    shipper_name = serializers.CharField(source="staff.user.full_name", read_only=True, default="")
    shipper_phone = serializers.CharField(source="staff.user.phone", read_only=True, default="")
    order_code = serializers.SerializerMethodField()
    order_total = serializers.SerializerMethodField()
    items_count = serializers.SerializerMethodField()
    plant_names = serializers.SerializerMethodField()
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = ShipPlants
        fields = [
            "id",
            "purchase_order",
            "rental_contract",
            "order_code",
            "order_total",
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
            "delivered_date",
            "confirmed_date",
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
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "ship_code", "created_at", "updated_at"]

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
                    role__in=[UserRole.DELIVERY, UserRole.STAFF, UserRole.ADMIN],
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

    def get_order_code(self, obj):
        if obj.purchase_order:
            return obj.purchase_order.order_code
        if obj.rental_contract:
            return obj.rental_contract.contract_code
        return ""

    def get_order_total(self, obj):
        if obj.purchase_order:
            return obj.purchase_order.total_amount
        if obj.rental_contract:
            return obj.rental_contract.total_value
        return 0

    def get_items_count(self, obj):
        if obj.purchase_order and hasattr(obj.purchase_order, "details"):
            return obj.purchase_order.details.count()
        if obj.rental_contract and obj.rental_contract.rental_order:
            return obj.rental_contract.rental_order.details.count()
        return 0

    def get_plant_names(self, obj):
        names = []
        if obj.purchase_order and hasattr(obj.purchase_order, "details"):
            for d in obj.purchase_order.details.all()[:3]:
                if d.plant_detail and d.plant_detail.plant:
                    names.append(d.plant_detail.plant.name)
        elif obj.rental_contract and obj.rental_contract.rental_order:
            for d in obj.rental_contract.rental_order.details.all()[:3]:
                if d.plant_detail and d.plant_detail.plant:
                    names.append(d.plant_detail.plant.name)
        return names


class ContractTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContractTemplate
        fields = [
            "id",
            "name",
            "description",
            "content_html",
            "header_text",
            "footer_text",
            "repeat_header_footer",
            "is_default",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def update(self, instance, validated_data):
        if validated_data.get("is_default"):
            ContractTemplate.objects.exclude(pk=instance.pk).update(is_default=False)
        return super().update(instance, validated_data)

    def create(self, validated_data):
        if validated_data.get("is_default"):
            ContractTemplate.objects.update(is_default=False)
        return super().create(validated_data)


class RentalContractSerializer(serializers.ModelSerializer):
    maintenance_tasks = MaintenanceTaskSerializer(many=True, read_only=True)
    ship_tasks = ShipPlantsSerializer(many=True, read_only=True)
    order_code = serializers.CharField(source="rental_order.order_code", read_only=True)
    customer_name = serializers.CharField(source="rental_order.recipient_name", read_only=True, default="")
    customer_phone = serializers.CharField(source="rental_order.recipient_phone", read_only=True, default="")
    template_name = serializers.CharField(source="template.name", read_only=True, default="")
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = RentalContract
        fields = [
            "id",
            "rental_order",
            "order_code",
            "customer_name",
            "customer_phone",
            "template",
            "template_name",
            "contract_code",
            "signed_date",
            "start_date",
            "end_date",
            "total_value",
            "deposit_amount",
            "status",
            "status_display",
            "contract_data",
            "terms_and_conditions",
            "contract_file_url",
            "maintenance_tasks",
            "ship_tasks",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def _merge_contract_fields(self, validated_data, instance=None):
        rental_order = validated_data.get("rental_order") or (instance.rental_order if instance else None)
        template = validated_data.get("template") or (instance.template if instance else None) or ensure_default_contract_template()
        validated_data.setdefault("template", template)

        deposit_amount = validated_data.get("deposit_amount")
        if (deposit_amount is None or deposit_amount == 0) and rental_order is not None:
            computed_deposit = rental_order.deposit_amount or calculate_rental_deposit_amount(rental_order)
            validated_data["deposit_amount"] = computed_deposit

        if not validated_data.get("terms_and_conditions"):
            contract_data = validated_data.get("contract_data") or (instance.contract_data if instance else {})
            context = build_contract_context(
                rental_order=rental_order,
                contract_data=contract_data,
                contract_code=validated_data.get("contract_code") or (instance.contract_code if instance else ""),
                start_date=validated_data.get("start_date") or (instance.start_date if instance else None),
                end_date=validated_data.get("end_date") or (instance.end_date if instance else None),
                total_value=validated_data.get("total_value") if "total_value" in validated_data else (instance.total_value if instance else None),
                deposit_amount=validated_data.get("deposit_amount"),
            )
            validated_data["terms_and_conditions"] = render_contract_html(template.content_html, context)

    def create(self, validated_data):
        self._merge_contract_fields(validated_data)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        self._merge_contract_fields(validated_data, instance=instance)
        return super().update(instance, validated_data)


class RentalOrderSerializer(serializers.ModelSerializer):
    details = RentalOrderDetailSerializer(many=True, read_only=True)
    contract = RentalContractSerializer(read_only=True)
    user_email = serializers.CharField(source="user.email", read_only=True)
    order_code = serializers.CharField(required=False, allow_blank=True)
    plant_detail_id = serializers.UUIDField(write_only=True, required=False)
    quantity = serializers.IntegerField(write_only=True, required=False, min_value=1, default=1)
    contract_data = serializers.DictField(write_only=True, required=False, default=dict)
    auto_create_contract = serializers.BooleanField(write_only=True, required=False, default=True)

    class Meta:
        model = RentalOrder
        fields = [
            "id",
            "user",
            "user_email",
            "order_code",
            "start_date",
            "end_date",
            "total_rental_amount",
            "deposit_amount",
            "status",
            "delivery_address",
            "recipient_name",
            "recipient_phone",
            "notes",
            "plant_detail_id",
            "quantity",
            "contract_data",
            "auto_create_contract",
            "details",
            "contract",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "user", "created_at", "updated_at"]

    @transaction.atomic
    def create(self, validated_data):
        plant_detail_id = validated_data.pop("plant_detail_id", None)
        quantity = int(validated_data.pop("quantity", 1) or 1)
        contract_data = validated_data.pop("contract_data", None) or {}
        auto_create_contract = validated_data.pop("auto_create_contract", True)

        if not validated_data.get("order_code"):
            validated_data["order_code"] = f"RNT-{uuid.uuid4().hex[:8].upper()}"

        plant_detail = None
        if plant_detail_id:
            plant_detail = PlantsDetail.objects.select_related("plant").filter(pk=plant_detail_id).first()
            if not plant_detail:
                raise serializers.ValidationError({"plant_detail_id": "Không tìm thấy phân loại cây cảnh."})
            if plant_detail.plant.service_type == PlantServiceType.BUY_ONLY:
                raise serializers.ValidationError({"plant_detail_id": "Cây cảnh này chỉ hỗ trợ mua, không hỗ trợ cho thuê."})

        start_date = validated_data["start_date"]
        end_date = validated_data["end_date"]
        duration_days = max(1, (end_date - start_date).days)
        months = max(1, round(duration_days / 30))

        if plant_detail:
            unit_rental = Decimal(plant_detail.rental_price or 0)
            unit_sale = Decimal(plant_detail.sale_price or 0)
            if not validated_data.get("total_rental_amount"):
                validated_data["total_rental_amount"] = (unit_rental * Decimal(quantity) * Decimal(months)).quantize(Decimal("1"))
            if not validated_data.get("deposit_amount"):
                validated_data["deposit_amount"] = (unit_sale * Decimal(quantity) * RENTAL_DEPOSIT_RATE).quantize(Decimal("1"))

        rental_order = super().create(validated_data)

        if plant_detail:
            line_total = (Decimal(plant_detail.rental_price or 0) * Decimal(quantity) * Decimal(months)).quantize(Decimal("1"))
            RentalOrderDetail.objects.create(
                rental_order=rental_order,
                plant_detail=plant_detail,
                quantity=quantity,
                rental_price=plant_detail.rental_price or 0,
                rental_duration_days=duration_days,
                total_price=line_total,
            )

        if auto_create_contract:
            template = ensure_default_contract_template()
            contract_code = f"{rental_order.order_code}/HĐTC-KB"
            deposit = rental_order.deposit_amount or calculate_rental_deposit_amount(rental_order)
            context = build_contract_context(
                rental_order=rental_order,
                contract_data=contract_data,
                contract_code=contract_code,
                start_date=rental_order.start_date,
                end_date=rental_order.end_date,
                total_value=rental_order.total_rental_amount,
                deposit_amount=deposit,
            )
            RentalContract.objects.create(
                rental_order=rental_order,
                template=template,
                contract_code=contract_code,
                start_date=rental_order.start_date,
                end_date=rental_order.end_date,
                total_value=rental_order.total_rental_amount,
                deposit_amount=deposit,
                status=RentalContract.ContractStatus.DRAFT,
                contract_data=contract_data,
                terms_and_conditions=render_contract_html(template.content_html, context),
            )

        return rental_order
