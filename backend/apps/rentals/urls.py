from django.urls import path
from apps.rentals.views import (
    AdminRunRentalSchedulerView,
    MaintenanceTaskAutoAssignView,
    MaintenanceTaskCompleteView,
    MaintenanceTaskDetailView,
    MaintenanceTaskListCreateView,
    MaintenanceTaskRescheduleView,
    MaintenanceTaskStartView,
    RentalContractDetailView,
    RentalContractGenerateScheduleView,
    RentalContractListCreateView,
    RentalContractReportIssueView,
    RentalOrderDetailView,
    RentalOrderListCreateView,
    ShipPlantsDetailView,
    ShipPlantsListCreateView,
    StaffMyTasksView,
)

app_name = "rentals"

urlpatterns = [
    path("orders/", RentalOrderListCreateView.as_view(), name="rental-order-list"),
    path("orders/<uuid:pk>/", RentalOrderDetailView.as_view(), name="rental-order-detail"),
    path("contracts/", RentalContractListCreateView.as_view(), name="rental-contract-list"),
    path("contracts/<uuid:pk>/", RentalContractDetailView.as_view(), name="rental-contract-detail"),
    path("contracts/<uuid:pk>/generate-schedule/", RentalContractGenerateScheduleView.as_view(), name="rental-contract-generate-schedule"),
    path("contracts/<uuid:pk>/report-issue/", RentalContractReportIssueView.as_view(), name="rental-contract-report-issue"),
    path("maintenance-tasks/", MaintenanceTaskListCreateView.as_view(), name="maintenance-task-list"),
    path("maintenance-tasks/auto-assign/", MaintenanceTaskAutoAssignView.as_view(), name="maintenance-task-auto-assign"),
    path("maintenance-tasks/<uuid:pk>/", MaintenanceTaskDetailView.as_view(), name="maintenance-task-detail"),
    path("maintenance-tasks/<uuid:pk>/start/", MaintenanceTaskStartView.as_view(), name="maintenance-task-start"),
    path("maintenance-tasks/<uuid:pk>/complete/", MaintenanceTaskCompleteView.as_view(), name="maintenance-task-complete"),
    path("maintenance-tasks/<uuid:pk>/reschedule/", MaintenanceTaskRescheduleView.as_view(), name="maintenance-task-reschedule"),
    path("ship-plants/", ShipPlantsListCreateView.as_view(), name="ship-plants-list"),
    path("ship-plants/<uuid:pk>/", ShipPlantsDetailView.as_view(), name="ship-plants-detail"),
    path("staff/my-tasks/", StaffMyTasksView.as_view(), name="staff-my-tasks"),
    path("admin/run-scheduler/", AdminRunRentalSchedulerView.as_view(), name="admin-run-scheduler"),
]
