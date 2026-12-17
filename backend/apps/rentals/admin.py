from django.contrib import admin
from apps.rentals.models import (
    ContractSignature,
    RentalOrder,
    RentalOrderDetail,
    RentalContract,
    MaintenanceTask,
    MaintenanceTaskItem,
    PlantDamageReport,
    RentalExtension,
    RentalReturn,
    DepositSettlement,
    ShipPlants,
)


class RentalOrderDetailInline(admin.TabularInline):
    model = RentalOrderDetail
    extra = 0


@admin.register(RentalOrder)
class RentalOrderAdmin(admin.ModelAdmin):
    list_display = ("order_code", "user", "status", "start_date", "end_date", "total_rental_amount", "deposit_amount")
    list_filter = ("status", "start_date", "end_date")
    search_fields = ("order_code", "user__email", "recipient_name", "recipient_phone")
    inlines = [RentalOrderDetailInline]


@admin.register(RentalOrderDetail)
class RentalOrderDetailAdmin(admin.ModelAdmin):
    list_display = ("rental_order", "plant_detail", "quantity", "rental_price", "rental_duration_days", "total_price")
    search_fields = ("rental_order__order_code", "plant_detail__sku")


class MaintenanceTaskInline(admin.TabularInline):
    model = MaintenanceTask
    extra = 0


class ShipPlantsInline(admin.TabularInline):
    model = ShipPlants
    extra = 0


@admin.register(RentalContract)
class RentalContractAdmin(admin.ModelAdmin):
    list_display = ("contract_code", "rental_order", "status", "start_date", "end_date", "total_value", "deposit_amount")
    list_filter = ("status", "start_date", "end_date")
    search_fields = ("contract_code", "rental_order__order_code")
    inlines = [MaintenanceTaskInline, ShipPlantsInline]


@admin.register(MaintenanceTask)
class MaintenanceTaskAdmin(admin.ModelAdmin):
    list_display = ("task_code", "rental_contract", "staff", "title", "scheduled_date", "status", "health_status")
    list_filter = ("status", "health_status", "scheduled_date")
    search_fields = ("task_code", "title", "rental_contract__contract_code")


@admin.register(ShipPlants)
class ShipPlantsAdmin(admin.ModelAdmin):
    list_display = ("ship_code", "ship_type", "purchase_order", "rental_contract", "staff", "status", "cod_amount", "cod_collected", "scheduled_date")
    list_filter = ("ship_type", "status", "scheduled_date", "cod_collected")
    search_fields = ("ship_code", "purchase_order__order_code", "rental_contract__contract_code", "recipient_name", "recipient_phone")


@admin.register(ContractSignature)
class ContractSignatureAdmin(admin.ModelAdmin):
    list_display = ("contract", "email", "signed_at", "ip_address", "created_at")
    search_fields = ("contract__contract_code", "email")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(MaintenanceTaskItem)
class MaintenanceTaskItemAdmin(admin.ModelAdmin):
    list_display = ("task", "asset", "health_status", "updated_at")
    list_filter = ("health_status",)
    search_fields = ("task__task_code", "asset__asset_code")


@admin.register(PlantDamageReport)
class PlantDamageReportAdmin(admin.ModelAdmin):
    list_display = ("contract", "asset", "status", "cause", "severity", "compensation_status", "created_at")
    list_filter = ("status", "cause", "severity", "compensation_status")
    search_fields = ("contract__contract_code", "asset__asset_code")


@admin.register(RentalExtension)
class RentalExtensionAdmin(admin.ModelAdmin):
    list_display = ("contract", "months", "previous_end_date", "new_end_date", "amount", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("contract__contract_code",)


@admin.register(RentalReturn)
class RentalReturnAdmin(admin.ModelAdmin):
    list_display = ("contract", "status", "auto_confirmed", "confirm_deadline", "created_at")
    list_filter = ("status",)
    search_fields = ("contract__contract_code",)


@admin.register(DepositSettlement)
class DepositSettlementAdmin(admin.ModelAdmin):
    list_display = ("contract", "deposit_amount", "compensation_amount", "refund_amount", "amount_due", "status")
    list_filter = ("status",)
    search_fields = ("contract__contract_code",)
