from datetime import timedelta
from django.db.models import Case, Sum, Value, When
from django.db.models.functions import ExtractMonth
from django.utils import timezone

from apps.accounts.constants.dashboard import (
    CATEGORY_ACCESSORY_REGEX,
    CATEGORY_DESKTOP_REGEX,
    CATEGORY_INDOOR_REGEX,
    CONSULT_STATUS_NOT_CALLED,
    CONSULT_STATUS_SUPPORTED,
    CONSULT_TOPIC_TEMPLATE,
    DASHBOARD_DEFAULT_PERIOD,
    DASHBOARD_PERIOD_ALL,
    DASHBOARD_PERIOD_LAST_7_DAYS,
    DASHBOARD_PERIOD_THIS_MONTH,
    DASHBOARD_PERIOD_TODAY,
    DASHBOARD_VALID_PERIODS,
    DEFAULT_CONSULT_NOTE,
    DEFAULT_CUSTOMER_INITIALS,
    DEFAULT_CUSTOMER_NAME,
    DEFAULT_PLANT_NAME,
    DEFAULT_REVENUE_TREND_PCT,
    EXPIRING_CONTRACT_DAYS_THRESHOLD,
    EXTRA_PRODUCTS_TEMPLATE,
    FULL_TREND_PCT,
    LAST_7_DAYS_OFFSET,
    MIN_REVENUE_AMOUNT,
    MONTH_LABEL_PREFIX,
    MONTHS_IN_YEAR,
    ORDER_TYPE_PURCHASE,
    ORDER_TYPE_RENTAL,
    PERCENT_MULTIPLIER,
    RECENT_CONSULTS_LIMIT,
    RECENT_ORDERS_LIMIT,
)
from apps.accounts.models import User
from apps.catalog.models import Plants, PlantsDetail
from apps.orders.models import PurchaseOrder
from apps.payments.models import Refund
from apps.rentals.models import RentalContract, RentalOrder


def _resolve_period_bounds(period: str, now):
    """
    Return (current_start, previous_start, previous_end, compare_current_start)
    for the requested dashboard period.
    """
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    this_month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    prev_month_end = this_month_start
    prev_month_start = (this_month_start - timedelta(days=1)).replace(
        day=1, hour=0, minute=0, second=0, microsecond=0
    )

    if period == DASHBOARD_PERIOD_TODAY:
        return (
            today_start,
            today_start - timedelta(days=1),
            today_start,
            today_start,
        )

    if period == DASHBOARD_PERIOD_LAST_7_DAYS:
        current_start = today_start - timedelta(days=LAST_7_DAYS_OFFSET)
        return (
            current_start,
            current_start - timedelta(days=LAST_7_DAYS_OFFSET + 1),
            current_start,
            current_start,
        )

    if period == DASHBOARD_PERIOD_THIS_MONTH:
        return (
            this_month_start,
            prev_month_start,
            prev_month_end,
            this_month_start,
        )

    # All-time view still compares current month vs previous month for trend %
    return (None, prev_month_start, prev_month_end, this_month_start)


def _sum_net_revenue(start=None, end=None) -> dict:
    """Compute completed purchase, rental, refund, and net revenue in [start, end)."""
    date_filters = {}
    if start is not None:
        date_filters["created_at__gte"] = start
    if end is not None:
        date_filters["created_at__lt"] = end

    purchase_rev = (
        PurchaseOrder.objects.filter(
            status=PurchaseOrder.OrderStatus.COMPLETED, **date_filters
        ).aggregate(total=Sum("total_amount"))["total"]
        or MIN_REVENUE_AMOUNT
    )
    rental_rev = (
        RentalOrder.objects.filter(
            status=RentalOrder.RentalStatus.COMPLETED, **date_filters
        ).aggregate(total=Sum("total_rental_amount"))["total"]
        or MIN_REVENUE_AMOUNT
    )
    gross_revenue = purchase_rev + rental_rev

    total_refunds = (
        Refund.objects.filter(
            status=Refund.RefundStatus.COMPLETED, **date_filters
        ).aggregate(total=Sum("amount"))["total"]
        or MIN_REVENUE_AMOUNT
    )
    net_revenue = max(MIN_REVENUE_AMOUNT, gross_revenue - total_refunds)

    return {
        "purchase_revenue": purchase_rev,
        "rental_revenue": rental_rev,
        "gross_revenue": gross_revenue,
        "total_refunds": total_refunds,
        "total_revenue": net_revenue,
    }


def _get_revenue_metrics(period: str, now) -> dict:
    """Compute net revenue for the selected period and trend vs previous period."""
    current_start, prev_start, prev_end, compare_start = _resolve_period_bounds(
        period, now
    )

    current_metrics = _sum_net_revenue(start=current_start)
    compare_metrics = (
        current_metrics
        if compare_start == current_start
        else _sum_net_revenue(start=compare_start)
    )
    previous_metrics = _sum_net_revenue(start=prev_start, end=prev_end)

    current_val = compare_metrics["total_revenue"]
    previous_val = previous_metrics["total_revenue"]

    if previous_val > 0:
        revenue_trend_pct = round(
            float(((current_val - previous_val) / previous_val) * PERCENT_MULTIPLIER),
            1,
        )
    elif current_val > 0:
        revenue_trend_pct = FULL_TREND_PCT
    else:
        revenue_trend_pct = DEFAULT_REVENUE_TREND_PCT

    return {
        **current_metrics,
        "revenue_trend_pct": revenue_trend_pct,
    }


def _get_order_counts(current_start=None) -> dict:
    """Count total and pending purchase and rental orders in the selected period."""
    date_filters = {"created_at__gte": current_start} if current_start else {}

    total_purchase_orders = PurchaseOrder.objects.filter(**date_filters).count()
    total_rental_orders = RentalOrder.objects.filter(**date_filters).count()

    pending_purchase_orders = PurchaseOrder.objects.filter(
        status=PurchaseOrder.OrderStatus.PENDING, **date_filters
    ).count()
    pending_rental_orders = RentalOrder.objects.filter(
        status=RentalOrder.RentalStatus.PENDING, **date_filters
    ).count()

    today_date = timezone.localdate()
    expiring_threshold = today_date + timedelta(days=EXPIRING_CONTRACT_DAYS_THRESHOLD)
    active_contracts = RentalContract.objects.filter(
        status=RentalContract.ContractStatus.ACTIVE
    ).count()
    pending_contracts = RentalContract.objects.filter(
        status__in=[
            RentalContract.ContractStatus.PENDING,
            RentalContract.ContractStatus.DRAFT,
        ]
    ).count()
    approved_contracts = RentalContract.objects.filter(
        status=RentalContract.ContractStatus.APPROVED
    ).count()
    cancellation_pending_contracts = RentalContract.objects.filter(
        status=RentalContract.ContractStatus.CANCELLATION_PENDING
    ).count()
    expiring_contracts = RentalContract.objects.filter(
        status=RentalContract.ContractStatus.ACTIVE,
        end_date__gte=today_date,
        end_date__lte=expiring_threshold,
    ).count()

    return {
        "total_purchase_orders": total_purchase_orders,
        "total_rental_orders": total_rental_orders,
        "total_orders": total_purchase_orders + total_rental_orders,
        "pending_orders": pending_purchase_orders + pending_rental_orders,
        "pending_rental_orders": pending_rental_orders,
        "active_contracts": active_contracts,
        "pending_contracts": pending_contracts,
        "approved_contracts": approved_contracts,
        "cancellation_pending_contracts": cancellation_pending_contracts,
        "expiring_contracts": expiring_contracts,
    }


def _get_inventory_metrics() -> dict:
    """Compute active plant inventory and category breakdown."""
    total_plants = Plants.objects.filter(is_active=True).count()
    stock_sum = (
        PlantsDetail.objects.filter(plant__is_active=True).aggregate(
            total=Sum("stock_quantity")
        )["total"]
        or 0
    )
    total_inventory = int(stock_sum) if stock_sum > 0 else int(total_plants)

    indoor_plants = Plants.objects.filter(
        is_active=True, category__name__iregex=CATEGORY_INDOOR_REGEX
    ).count()
    desktop_plants = Plants.objects.filter(
        is_active=True, category__name__iregex=CATEGORY_DESKTOP_REGEX
    ).count()
    accessory_plants = Plants.objects.filter(
        is_active=True, category__name__iregex=CATEGORY_ACCESSORY_REGEX
    ).count()

    classified_plants = indoor_plants + desktop_plants + accessory_plants
    unclassified_plants = max(0, total_plants - classified_plants)

    if total_plants > 0:
        indoor_count = indoor_plants + unclassified_plants
        desktop_count = desktop_plants
        accessory_count = accessory_plants

        if total_inventory != total_plants:
            ratio = total_inventory / total_plants
            indoor_count = int(round(indoor_count * ratio))
            desktop_count = int(round(desktop_count * ratio))
            accessory_count = max(0, total_inventory - (indoor_count + desktop_count))
    else:
        indoor_count = 0
        desktop_count = 0
        accessory_count = 0

    return {
        "total_plants": total_plants,
        "total_inventory": total_inventory,
        "inventory_indoor": indoor_count,
        "inventory_desktop": desktop_count,
        "inventory_accessory": accessory_count,
    }


def _get_recent_orders(
    current_start=None, limit: int = RECENT_ORDERS_LIMIT
) -> list[dict]:
    """Fetch most recent purchase and rental orders formatted for the dashboard summary."""
    date_filters = {"created_at__gte": current_start} if current_start else {}
    recent_purchases = (
        PurchaseOrder.objects.filter(**date_filters)
        .select_related("user")
        .prefetch_related("details__plant_detail__plant")
        .order_by("-created_at")[:limit]
    )
    recent_rentals = (
        RentalOrder.objects.filter(**date_filters)
        .select_related("user")
        .prefetch_related("details__plant_detail__plant")
        .order_by("-created_at")[:limit]
    )

    combined = []
    for order in recent_purchases:
        details = list(order.details.all())
        first_detail = details[0] if details else None
        plant_name = DEFAULT_PLANT_NAME
        if first_detail and first_detail.plant_detail and first_detail.plant_detail.plant:
            plant_name = first_detail.plant_detail.plant.name
        other_count = len(details) - 1
        if other_count > 0:
            plant_name += EXTRA_PRODUCTS_TEMPLATE.format(count=other_count)

        customer_name = order.recipient_name or (
            order.user.get_full_name() if order.user else DEFAULT_CUSTOMER_NAME
        )
        combined.append(
            {
                "id": order.order_code,
                "detail_id": str(order.id),
                "order_type": ORDER_TYPE_PURCHASE,
                "customer_name": customer_name,
                "product_name": plant_name,
                "special_note": order.notes or "",
                "status": order.status.lower(),
                "total": float(order.total_amount),
                "_created_at": order.created_at,
            }
        )

    for rental in recent_rentals:
        details = list(rental.details.all())
        first_detail = details[0] if details else None
        plant_name = DEFAULT_PLANT_NAME
        if first_detail and first_detail.plant_detail and first_detail.plant_detail.plant:
            plant_name = first_detail.plant_detail.plant.name
        other_count = len(details) - 1
        if other_count > 0:
            plant_name += EXTRA_PRODUCTS_TEMPLATE.format(count=other_count)

        customer_name = rental.recipient_name or (
            rental.user.get_full_name() if rental.user else DEFAULT_CUSTOMER_NAME
        )
        combined.append(
            {
                "id": rental.order_code,
                "detail_id": str(rental.id),
                "order_type": ORDER_TYPE_RENTAL,
                "customer_name": customer_name,
                "product_name": plant_name,
                "special_note": rental.notes or "",
                "status": rental.status.lower(),
                "total": float(rental.total_rental_amount),
                "_created_at": rental.created_at,
            }
        )

    combined.sort(key=lambda item: item["_created_at"], reverse=True)
    for item in combined:
        item.pop("_created_at", None)
    return combined[:limit]


def _get_recent_consults(
    current_start=None, limit: int = RECENT_CONSULTS_LIMIT
) -> list[dict]:
    """Fetch most recent rental requests formatted as consult items, prioritizing PENDING first."""
    date_filters = {"created_at__gte": current_start} if current_start else {}
    recent_rentals = (
        RentalOrder.objects.filter(**date_filters)
        .select_related("user")
        .annotate(
            priority_rank=Case(
                When(status=RentalOrder.RentalStatus.PENDING, then=Value(0)),
                default=Value(1),
            )
        )
        .order_by("priority_rank", "-created_at")[:limit]
    )
    recent_consults = []
    for rental in recent_rentals:
        customer_name = rental.recipient_name or (
            rental.user.get_full_name() if rental.user else DEFAULT_CUSTOMER_NAME
        )
        parts = customer_name.strip().split()
        initials = (
            "".join(part[0].upper() for part in parts[:2])
            if parts
            else DEFAULT_CUSTOMER_INITIALS
        )

        recent_consults.append(
            {
                "id": rental.order_code,
                "initials": initials,
                "customer_name": customer_name,
                "phone": rental.recipient_phone,
                "topic": CONSULT_TOPIC_TEMPLATE.format(order_code=rental.order_code),
                "note": rental.notes or DEFAULT_CONSULT_NOTE,
                "status": (
                    CONSULT_STATUS_NOT_CALLED
                    if rental.status == RentalOrder.RentalStatus.PENDING
                    else CONSULT_STATUS_SUPPORTED
                ),
            }
        )
    return recent_consults


def _get_monthly_revenue_series(now) -> list[dict]:
    """Return 12 monthly buckets (T1..T12) for purchase, rental, and total revenue in current year."""
    year = now.year
    purchase_rows = (
        PurchaseOrder.objects.filter(
            status=PurchaseOrder.OrderStatus.COMPLETED,
            created_at__year=year,
        )
        .annotate(month=ExtractMonth("created_at"))
        .values("month")
        .annotate(total=Sum("total_amount"))
    )
    rental_rows = (
        RentalOrder.objects.filter(
            status=RentalOrder.RentalStatus.COMPLETED,
            created_at__year=year,
        )
        .annotate(month=ExtractMonth("created_at"))
        .values("month")
        .annotate(total=Sum("total_rental_amount"))
    )

    purchase_by_month = {int(r["month"]): float(r["total"] or 0) for r in purchase_rows if r["month"]}
    rental_by_month = {int(r["month"]): float(r["total"] or 0) for r in rental_rows if r["month"]}

    series = []
    for m in range(1, MONTHS_IN_YEAR + 1):
        p_val = purchase_by_month.get(m, 0.0)
        r_val = rental_by_month.get(m, 0.0)
        series.append(
            {
                "month": m,
                "label": f"{MONTH_LABEL_PREFIX}{m}",
                "purchase_revenue": p_val,
                "rental_revenue": r_val,
                "total_revenue": p_val + r_val,
            }
        )
    return series


def _get_actionable_contracts(limit: int = 5) -> list[dict]:
    """Return rental contracts requiring Admin/Staff action, prioritized by urgency."""
    contracts = (
        RentalContract.objects.filter(
            status__in=[
                RentalContract.ContractStatus.CANCELLATION_PENDING,
                RentalContract.ContractStatus.PENDING,
                RentalContract.ContractStatus.DRAFT,
                RentalContract.ContractStatus.APPROVED,
            ]
        )
        .select_related("rental_order__user")
        .annotate(
            priority_rank=Case(
                When(status=RentalContract.ContractStatus.CANCELLATION_PENDING, then=Value(0)),
                When(status=RentalContract.ContractStatus.PENDING, then=Value(1)),
                When(status=RentalContract.ContractStatus.DRAFT, then=Value(1)),
                default=Value(2),
            )
        )
        .order_by("priority_rank", "-created_at")[:limit]
    )

    items = []
    for contract in contracts:
        order = contract.rental_order
        customer_name = (
            (order.recipient_name if order else "")
            or (order.user.get_full_name() if order and order.user else "")
            or DEFAULT_CUSTOMER_NAME
        )
        parts = customer_name.strip().split()
        initials = (
            "".join(part[0].upper() for part in parts[:2])
            if parts
            else DEFAULT_CUSTOMER_INITIALS
        )
        items.append(
            {
                "id": str(contract.id),
                "contract_code": contract.contract_code,
                "order_code": order.order_code if order else "",
                "initials": initials,
                "customer_name": customer_name,
                "phone": order.recipient_phone if order else "",
                "status": contract.status,
                "status_display": contract.get_status_display(),
                "total_value": float(contract.total_value or 0),
                "deposit_amount": float(contract.deposit_amount or 0),
                "start_date": contract.start_date.isoformat() if contract.start_date else "",
                "end_date": contract.end_date.isoformat() if contract.end_date else "",
            }
        )
    return items


def get_admin_dashboard_summary(period: str = DASHBOARD_DEFAULT_PERIOD) -> dict:
    """Aggregate all KPI stats, monthly revenue, recent orders, and actionable contracts."""
    normalized_period = (
        period if period in DASHBOARD_VALID_PERIODS else DASHBOARD_DEFAULT_PERIOD
    )
    now = timezone.now()
    current_start, _, _, _ = _resolve_period_bounds(normalized_period, now)

    revenue = _get_revenue_metrics(normalized_period, now)
    orders = _get_order_counts(current_start)
    inventory = _get_inventory_metrics()
    recent_orders = _get_recent_orders(current_start)
    recent_consults = _get_recent_consults(current_start)
    monthly_revenue = _get_monthly_revenue_series(now)
    actionable_contracts = _get_actionable_contracts()

    new_consults_count = orders["pending_rental_orders"]

    return {
        "period": normalized_period,
        "stats": {
            "revenue": float(revenue["total_revenue"]),
            "purchase_revenue": float(revenue["purchase_revenue"]),
            "rental_revenue": float(revenue["rental_revenue"]),
            "gross_revenue": float(revenue["gross_revenue"]),
            "total_refunds": float(revenue["total_refunds"]),
            "revenue_trend_pct": float(revenue["revenue_trend_pct"]),
            "total_orders": orders["total_orders"],
            "pending_orders": orders["pending_orders"],
            "active_contracts": orders["active_contracts"],
            "pending_contracts": orders["pending_contracts"],
            "approved_contracts": orders["approved_contracts"],
            "cancellation_pending_contracts": orders["cancellation_pending_contracts"],
            "expiring_contracts": orders["expiring_contracts"],
            "total_inventory": inventory["total_inventory"],
            "inventory_indoor": inventory["inventory_indoor"],
            "inventory_desktop": inventory["inventory_desktop"],
            "inventory_accessory": inventory["inventory_accessory"],
            "new_consults": new_consults_count,
        },
        "monthly_revenue": monthly_revenue,
        "actionable_contracts": actionable_contracts,
        "recent_orders": recent_orders,
        "recent_consults": recent_consults,
        "total_revenue": float(revenue["total_revenue"]),
        "gross_revenue": float(revenue["gross_revenue"]),
        "total_refunds": float(revenue["total_refunds"]),
        "purchase_revenue": float(revenue["purchase_revenue"]),
        "rental_revenue": float(revenue["rental_revenue"]),
        "total_purchase_orders": orders["total_purchase_orders"],
        "total_rental_orders": orders["total_rental_orders"],
        "total_plants": inventory["total_plants"],
        "total_users": User.objects.count(),
    }
