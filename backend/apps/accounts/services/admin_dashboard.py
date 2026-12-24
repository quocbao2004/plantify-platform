from datetime import timedelta
from django.db.models import Case, Count, IntegerField, Q, Sum, Value, When
from django.db.models.functions import TruncMonth
from django.utils import timezone

from apps.accounts.constants.dashboard import (
    CATEGORY_ACCESSORY_REGEX,
    CATEGORY_DESKTOP_REGEX,
    CATEGORY_INDOOR_REGEX,
    CONSULT_STATUS_NOT_CALLED,
    CONSULT_STATUS_SUPPORTED,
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
    EXTRA_PRODUCTS_TEMPLATE,
    FULL_TREND_PCT,
    LAST_7_DAYS_OFFSET,
    MIN_REVENUE_AMOUNT,
    PERCENT_MULTIPLIER,
    RECENT_CONSULTS_LIMIT,
    RECENT_ORDERS_LIMIT,
    REVENUE_CHART_MONTH_COUNT,
)
from apps.accounts.models import User
from apps.catalog.models import Plants, PlantsDetail
from apps.consultations.constants import ConsultationStatus
from apps.consultations.models import ConsultationRequest
from apps.orders.models import PurchaseOrder
from apps.payments.models import Refund
from apps.rentals.models import RentalOrder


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
        )
        # Đơn mua đã hủy không nằm trong doanh thu ở trên nên không trừ thêm lần nữa.
        .exclude(transaction__purchase_order__status=PurchaseOrder.OrderStatus.CANCELLED)
        .aggregate(total=Sum("amount"))["total"]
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


def _get_monthly_revenue(now) -> list[dict]:
    """Return completed purchase and rental revenue for the latest calendar months."""
    current_month = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    starts = []
    for offset in range(REVENUE_CHART_MONTH_COUNT - 1, -1, -1):
        month_index = current_month.month - 1 - offset
        starts.append(current_month.replace(
            year=current_month.year + month_index // 12, month=month_index % 12 + 1,
        ))
    first, last = starts[0], starts[-1]
    end = last.replace(year=last.year + (last.month == 12), month=last.month % 12 + 1)

    # Mỗi loại đơn 1 truy vấn gom theo tháng, thay cho 2 truy vấn cho mỗi tháng.
    def totals_by_month(queryset, field):
        rows = (
            queryset.filter(created_at__gte=first, created_at__lt=end)
            .annotate(month=TruncMonth("created_at", tzinfo=first.tzinfo))
            .values("month")
            .annotate(total=Sum(field))
            .order_by()
        )
        return {row["month"].strftime("%Y-%m"): row["total"] or MIN_REVENUE_AMOUNT for row in rows}

    purchase = totals_by_month(
        PurchaseOrder.objects.filter(status=PurchaseOrder.OrderStatus.COMPLETED), "total_amount",
    )
    rental = totals_by_month(
        RentalOrder.objects.filter(status=RentalOrder.RentalStatus.COMPLETED), "total_rental_amount",
    )
    return [
        {
            "month": key,
            "purchase_revenue": float(purchase.get(key, MIN_REVENUE_AMOUNT)),
            "rental_revenue": float(rental.get(key, MIN_REVENUE_AMOUNT)),
        }
        for key in (start.strftime("%Y-%m") for start in starts)
    ]


def _get_order_counts(current_start=None) -> dict:
    """Count total and pending purchase and rental orders in the selected period."""
    date_filters = {"created_at__gte": current_start} if current_start else {}

    purchase_counts = PurchaseOrder.objects.filter(**date_filters).aggregate(
        total=Count("id"), pending=Count("id", filter=Q(status=PurchaseOrder.OrderStatus.PENDING)),
    )
    rental_counts = RentalOrder.objects.filter(**date_filters).aggregate(
        total=Count("id"), pending=Count("id", filter=Q(status=RentalOrder.RentalStatus.PENDING)),
    )
    total_purchase_orders = purchase_counts["total"]
    total_rental_orders = rental_counts["total"]
    pending_purchase_orders = purchase_counts["pending"]
    pending_rental_orders = rental_counts["pending"]

    return {
        "total_purchase_orders": total_purchase_orders,
        "total_rental_orders": total_rental_orders,
        "total_orders": total_purchase_orders + total_rental_orders,
        "pending_orders": pending_purchase_orders + pending_rental_orders,
        "pending_purchase_orders": pending_purchase_orders,
        "pending_rental_orders": pending_rental_orders,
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
    """Fetch most recent purchase orders formatted for the dashboard summary."""
    date_filters = {"created_at__gte": current_start} if current_start else {}
    recent_orders_qs = (
        PurchaseOrder.objects.filter(**date_filters)
        .select_related("user")
        .prefetch_related("details__plant_detail__plant")
        .order_by("-created_at")[:limit]
    )

    recent_orders = []
    for order in recent_orders_qs:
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
        recent_orders.append(
            {
                "id": order.order_code,
                "customer_name": customer_name,
                "product_name": plant_name,
                "special_note": order.notes or "",
                "status": order.status.lower(),
                "total": float(order.total_amount),
            }
        )
    return recent_orders


def _get_recent_consults(
    current_start=None, limit: int = RECENT_CONSULTS_LIMIT
) -> list[dict]:
    """Fetch consultation requests prioritizing PENDING items first."""
    date_filters = {"created_at__gte": current_start} if current_start else {}
    recent_requests = (
        ConsultationRequest.objects.filter(**date_filters)
        .exclude(status=ConsultationStatus.CANCELLED)
        .annotate(
            priority_rank=Case(
                When(status=ConsultationStatus.PENDING, then=Value(0)),
                When(status=ConsultationStatus.IN_PROGRESS, then=Value(1)),
                default=Value(2),
                output_field=IntegerField(),
            )
        )
        .select_related("plant")
        .order_by("priority_rank", "-created_at")[:limit]
    )
    recent_consults = []
    for consult in recent_requests:
        customer_name = consult.customer_name or DEFAULT_CUSTOMER_NAME
        parts = customer_name.strip().split()
        initials = (
            "".join(part[0].upper() for part in parts[:2])
            if parts
            else DEFAULT_CUSTOMER_INITIALS
        )
        topic_text = consult.get_topic_display()
        if consult.plant:
            topic_text = f"{topic_text} • {consult.plant.name}"

        recent_consults.append(
            {
                "id": consult.request_code,
                "initials": initials,
                "customer_name": customer_name,
                "phone": consult.phone,
                "topic": topic_text,
                "note": consult.notes or DEFAULT_CONSULT_NOTE,
                "status": (
                    CONSULT_STATUS_NOT_CALLED
                    if consult.status == ConsultationStatus.PENDING
                    else CONSULT_STATUS_SUPPORTED
                ),
            }
        )
    return recent_consults


def get_admin_dashboard_summary(period: str = DASHBOARD_DEFAULT_PERIOD) -> dict:
    """Aggregate all KPI stats, recent orders, and recent consults for Admin Dashboard."""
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

    consult_date_filters = {"created_at__gte": current_start} if current_start else {}
    new_consults_count = ConsultationRequest.objects.filter(
        status=ConsultationStatus.PENDING, **consult_date_filters
    ).count()

    return {
        "period": normalized_period,
        "stats": {
            "revenue": float(revenue["total_revenue"]),
            "gross_revenue": float(revenue["gross_revenue"]),
            "total_refunds": float(revenue["total_refunds"]),
            "revenue_trend_pct": float(revenue["revenue_trend_pct"]),
            "total_orders": orders["total_orders"],
            "pending_orders": orders["pending_orders"],
            "pending_purchase_orders": orders["pending_purchase_orders"],
            "pending_rental_orders": orders["pending_rental_orders"],
            "total_inventory": inventory["total_inventory"],
            "inventory_indoor": inventory["inventory_indoor"],
            "inventory_desktop": inventory["inventory_desktop"],
            "inventory_accessory": inventory["inventory_accessory"],
            "new_consults": new_consults_count,
        },
        "recent_orders": recent_orders,
        "recent_consults": recent_consults,
        "monthly_revenue": _get_monthly_revenue(now),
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
