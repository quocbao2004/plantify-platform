"""Trang tổng quan của khách: việc đang chờ khách làm và các con số tiền, gom trong một lần gọi.

Mỗi việc chỉ nói khách cần làm gì, hạn tới khi nào và mở ở đâu (đơn + tab); thao tác thật vẫn
nằm ở các khung của trang chi tiết đơn thuê, nên quy tắc nghiệp vụ không bị viết lại lần hai.
"""

from datetime import datetime, timedelta
from decimal import Decimal

from django.db.models import Q, Sum
from django.utils import timezone

from apps.orders.models import PurchaseOrder
from apps.payments.models import Refund, Transaction
from apps.rentals.constants.care import AUTO_CONFIRM_AFTER_HOURS
from apps.rentals.models import (
    DepositSettlement,
    MaintenanceTask,
    PlantDamageReport,
    RentalBuyout,
    RentalExtension,
    RentalInvoice,
    RentalOrder,
    RentalReturn,
    ShipPlants,
)
from apps.rentals.services.first_payment import first_payment_for

S = RentalOrder.RentalStatus
IN_PROGRESS = (S.PENDING, S.APPROVED, S.CONTRACT_SIGNED, S.PAID, S.PREPARED, S.HANDOVER)

# Tab của trang chi tiết đơn thuê nơi khách làm việc đó.
TAB_OVERVIEW, TAB_CONTRACT, TAB_PAYMENTS, TAB_CARE, TAB_EXTEND = "overview", "contract", "payments", "care", "extend"


def _todo(kind, *, order=None, contract=None, deadline=None, amount=None, target=None, tab=TAB_OVERVIEW, label=""):
    if contract is None and order is not None:
        contract = getattr(order, "contract", None)
    if order is None and contract is not None:
        order = contract.rental_order
    if isinstance(deadline, datetime):
        deadline = deadline.isoformat()
    elif deadline is not None:
        deadline = str(deadline)
    return {
        "kind": kind,
        "order_id": str(order.pk) if order else None,
        "order_code": order.order_code if order else "",
        "contract_code": contract.contract_code if contract else "",
        "deadline": deadline,
        "amount": str(amount) if amount is not None else None,
        "target_id": str(target) if target else None,
        "tab": tab,
        "label": label,
    }


def _rental_todos(user) -> list[dict]:
    todos = []
    orders = (
        RentalOrder.objects.filter(user=user, status__in=(S.APPROVED, S.CONTRACT_SIGNED, S.HANDOVER))
        .select_related("contract")
        .prefetch_related("details")
    )
    for order in orders:
        contract = getattr(order, "contract", None)
        if order.status == S.APPROVED and contract and contract.status == contract.ContractStatus.DRAFT:
            todos.append(_todo("SIGN_CONTRACT", order=order, deadline=contract.sign_deadline, tab=TAB_CONTRACT))
        elif order.status == S.CONTRACT_SIGNED and contract:
            todos.append(
                _todo("PAY_FIRST", order=order, deadline=order.payment_deadline, amount=first_payment_for(order).total)
            )
        elif order.status == S.HANDOVER:
            todos.append(_todo("CONFIRM_HANDOVER", order=order))

    contract_filter = {"rental_contract__rental_order__user": user}
    care = MaintenanceTask.objects.filter(
        **contract_filter,
        status=MaintenanceTask.TaskStatus.COMPLETED,
        customer_status=MaintenanceTask.CustomerStatus.PENDING,
    ).select_related("rental_contract__rental_order")
    for task in care:
        deadline = task.completed_date + timedelta(hours=AUTO_CONFIRM_AFTER_HOURS) if task.completed_date else None
        todos.append(
            _todo("CONFIRM_CARE", contract=task.rental_contract, deadline=deadline, target=task.pk, tab=TAB_CARE,
                  label=str(timezone.localdate(task.completed_date)) if task.completed_date else "")
        )

    by_contract = {"contract__rental_order__user": user}
    for invoice in RentalInvoice.objects.filter(**by_contract, status=RentalInvoice.Status.ISSUED).select_related(
        "contract__rental_order"
    ):
        todos.append(
            _todo("PAY_INVOICE", contract=invoice.contract, deadline=invoice.due_date, amount=invoice.amount,
                  target=invoice.pk, tab=TAB_PAYMENTS, label=invoice.invoice_code)
        )
    for extension in RentalExtension.objects.filter(
        **by_contract, status=RentalExtension.Status.APPROVED
    ).select_related("contract__rental_order"):
        todos.append(
            _todo("PAY_EXTENSION", contract=extension.contract, deadline=extension.previous_end_date,
                  amount=extension.amount, target=extension.pk, tab=TAB_EXTEND)
        )
    for buyout in RentalBuyout.objects.filter(
        **by_contract,
        status=RentalBuyout.Status.PENDING_PAYMENT,
        payment_choice=RentalBuyout.PaymentChoice.VNPAY,
    ).select_related("contract__rental_order"):
        todos.append(
            _todo("PAY_BUYOUT", contract=buyout.contract, amount=buyout.amount, target=buyout.pk, tab=TAB_EXTEND)
        )
    for report in PlantDamageReport.objects.filter(
        **by_contract, compensation_status=PlantDamageReport.CompensationStatus.PENDING
    ).select_related("contract__rental_order"):
        todos.append(
            _todo("REVIEW_COMPENSATION", contract=report.contract, deadline=report.complaint_deadline,
                  amount=report.compensation_amount, target=report.pk, tab=TAB_CARE)
        )
    for record in RentalReturn.objects.filter(**by_contract, status=RentalReturn.Status.PENDING).select_related(
        "contract__rental_order"
    ):
        todos.append(_todo("CONFIRM_RETURN", contract=record.contract, deadline=record.confirm_deadline, target=record.pk))
    for settlement in DepositSettlement.objects.filter(
        **by_contract, status=DepositSettlement.Status.AWAITING_PAYMENT
    ).select_related("contract__rental_order"):
        todos.append(_todo("PAY_SETTLEMENT", contract=settlement.contract, amount=settlement.amount_due))
    return todos


def _purchase_todos(user) -> list[dict]:
    waiting = PurchaseOrder.objects.filter(
        user=user,
        status=PurchaseOrder.OrderStatus.DELIVERING,
        ship_tasks__status=ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM,
    ).distinct()
    return [
        {
            "kind": "CONFIRM_PURCHASE_DELIVERY",
            "order_id": str(order.pk),
            "order_code": order.order_code,
            "contract_code": "",
            "deadline": None,
            "amount": None,
            "target_id": None,
            "tab": "",
            "label": "",
        }
        for order in waiting
    ]


def _sort_key(todo: dict):
    # Việc có hạn lên trước, hạn gần nhất trước; việc không có hạn xếp sau.
    return (todo["deadline"] is None, todo["deadline"] or "")


def customer_overview(user) -> dict:
    todos = sorted(_rental_todos(user) + _purchase_todos(user), key=_sort_key)
    today = timezone.localdate()

    active = RentalOrder.objects.filter(user=user, status=S.ACTIVE).prefetch_related("details")
    active = list(active)
    next_care = (
        MaintenanceTask.objects.filter(
            rental_contract__rental_order__in=active,
            status=MaintenanceTask.TaskStatus.SCHEDULED,
            scheduled_date__date__gte=today,
        )
        .order_by("scheduled_date")
        .values_list("scheduled_date", flat=True)
        .first()
    )
    paid = Transaction.objects.filter(
        user=user, status=Transaction.TransactionStatus.SUCCESS, transaction_date__year=today.year
    ).exclude(transaction_type=Transaction.TransactionType.REFUND)
    refunded = Refund.objects.filter(transaction__user=user, status=Refund.RefundStatus.COMPLETED)
    due = sum((Decimal(todo["amount"]) for todo in todos if todo["amount"] and todo["kind"].startswith("PAY_")), Decimal(0))

    return {
        "todos": todos,
        "summary": {
            "active_rentals": len(active),
            "plants_renting": sum(line.quantity for order in active for line in order.details.all()),
            "rentals_in_progress": RentalOrder.objects.filter(user=user, status__in=IN_PROGRESS).count(),
            "deposit_held": str(sum((order.deposit_amount for order in active), Decimal(0))),
            "amount_due": str(due),
            "spent_this_year": str(paid.aggregate(total=Sum("amount"))["total"] or Decimal(0)),
            "refunded_total": str(refunded.aggregate(total=Sum("amount"))["total"] or Decimal(0)),
            "pending_payments": Transaction.objects.filter(
                Q(user=user, status=Transaction.TransactionStatus.PENDING)
            ).count(),
            "next_care_date": timezone.localdate(next_care).isoformat() if next_care else None,
        },
    }
