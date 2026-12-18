"""
Background tasks for rental lifecycle scheduling and auto-assignment.
Compatible with Celery Beat when installed, and runnable directly via Django management command.
"""
from config.celery import app as celery_app
from apps.rentals.services.scheduler_runs import run_scheduled_once_today
from apps.rentals.services.task_assignment import auto_assign_pending_workloads


def check_rental_expirations():
    """Run the daily rental cycle once per day (a second beat on the same day is skipped)."""
    run = run_scheduled_once_today()
    return run.result if run else {}


def assign_pending_rental_tasks():
    """Auto-assign unassigned pending shipments and upcoming maintenance tasks."""
    return auto_assign_pending_workloads()


if celery_app is not None:
    check_rental_expirations = celery_app.task(name="rentals.check_rental_expirations")(check_rental_expirations)
    assign_pending_rental_tasks = celery_app.task(name="rentals.assign_pending_rental_tasks")(assign_pending_rental_tasks)
