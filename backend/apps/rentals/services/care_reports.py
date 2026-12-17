"""The customer reads each care report and confirms it, or raises a problem (6a step 3)."""
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.rentals.constants.care import (
    AUTO_CONFIRM_AFTER_HOURS,
    FEEDBACK_REQUIRED_ERROR,
    ISSUE_CONTRACT_NOT_ACTIVE_ERROR,
    ISSUE_FROM_FEEDBACK,
    REPORT_NOT_WAITING_ERROR,
)
from apps.rentals.models import MaintenanceTask, RentalContract
from apps.rentals.services.care_scheduler import create_issue_maintenance_task
from config.exceptions import BusinessRuleError, ConflictError

CustomerStatus = MaintenanceTask.CustomerStatus


def confirm_deadline(task: MaintenanceTask):
    """When an unanswered report counts as confirmed."""
    if task.customer_status != CustomerStatus.PENDING or not task.completed_date:
        return None
    return task.completed_date + timedelta(hours=AUTO_CONFIRM_AFTER_HOURS)


def auto_confirm_care_reports(now=None) -> int:
    """Reports the customer left unanswered for 48 hours are confirmed."""
    now = now or timezone.now()
    return MaintenanceTask.objects.filter(
        status=MaintenanceTask.TaskStatus.COMPLETED,
        customer_status=CustomerStatus.PENDING,
        completed_date__lte=now - timedelta(hours=AUTO_CONFIRM_AFTER_HOURS),
    ).update(customer_status=CustomerStatus.AUTO_CONFIRMED, customer_responded_at=now, updated_at=now)


def _lock_waiting(task: MaintenanceTask) -> MaintenanceTask:
    task = MaintenanceTask.objects.select_for_update(of=("self",)).select_related("rental_contract").get(pk=task.pk)
    if task.status != MaintenanceTask.TaskStatus.COMPLETED or task.customer_status != CustomerStatus.PENDING:
        raise ConflictError(REPORT_NOT_WAITING_ERROR)
    return task


@transaction.atomic
def confirm_care_report(task: MaintenanceTask) -> MaintenanceTask:
    task = _lock_waiting(task)
    task.customer_status = CustomerStatus.CONFIRMED
    task.customer_responded_at = timezone.now()
    task.save(update_fields=["customer_status", "customer_responded_at", "updated_at"])
    return task


@transaction.atomic
def dispute_care_report(task: MaintenanceTask, *, feedback: str) -> MaintenanceTask:
    """The customer is not satisfied: staff come back to check within 48 hours (BR-27)."""
    feedback = feedback.strip()
    if not feedback:
        raise BusinessRuleError(FEEDBACK_REQUIRED_ERROR)
    task = _lock_waiting(task)
    task.customer_status = CustomerStatus.DISPUTED
    task.customer_feedback = feedback
    task.customer_responded_at = timezone.now()
    task.save(update_fields=["customer_status", "customer_feedback", "customer_responded_at", "updated_at"])
    if task.rental_contract.status == RentalContract.ContractStatus.ACTIVE:
        create_issue_maintenance_task(
            task.rental_contract, description=ISSUE_FROM_FEEDBACK.format(task=task.task_code, feedback=feedback)
        )
    return task


def report_weak_plant(contract: RentalContract, *, description: str, scheduled_date=None) -> MaintenanceTask:
    """BR-27: only while the plants are at the customer's place."""
    if contract.status != RentalContract.ContractStatus.ACTIVE:
        raise ConflictError(ISSUE_CONTRACT_NOT_ACTIVE_ERROR)
    return create_issue_maintenance_task(contract, description=description, scheduled_date=scheduled_date)
