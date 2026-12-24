"""Báo cáo riêng mảng cho thuê: tiền thu theo khoản, theo tháng, tình hình hợp đồng và xuất Excel.

Tiền tính theo ngày tiền thực vào (giao dịch thành công, phiếu quyết toán, mua lại cấn cọc). Lần thanh toán
đầu gồm cọc + tiền thuê kỳ đầu + phí giao nên được tách theo số tiền đã chốt của đơn. Cọc không phải doanh thu:
chỉ tiền thuê nợ và bồi thường được trừ từ cọc khi quyết toán mới tính vào doanh thu.
"""
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from io import BytesIO

from django.db.models import Count, Q, Sum
from django.utils import timezone

from apps.catalog.models import PlantAsset
from apps.payments.models import Refund, Transaction
from apps.rentals.models import (
    DepositSettlement,
    RentalBuyout,
    RentalContract,
    RentalInvoice,
    RentalOrder,
    RentalOrderDetail,
)
from apps.rentals.services.first_payment import first_payment_for

ZERO = Decimal("0")
TType = Transaction.TransactionType

# Khoản doanh thu, theo thứ tự hiện trên báo cáo.
REVENUE_KEYS = [
    ("first_rent", "Tiền thuê kỳ đầu / trả trước"),
    ("monthly_invoices", "Hóa đơn tiền thuê hằng tháng"),
    ("extensions", "Gia hạn hợp đồng"),
    ("delivery_fees", "Phí giao cây"),
    ("buyouts", "Bán cây (khách mua lại)"),
    ("compensation", "Bồi thường hư hỏng"),
    ("rent_from_deposit", "Tiền thuê nợ trừ vào cọc"),
]
DEPOSIT_KEYS = [("deposits_received", "Cọc nhận vào"), ("deposits_refunded", "Cọc đã hoàn")]


def default_range(today: date | None = None) -> tuple[date, date]:
    """Mặc định 12 tháng gần nhất, tính từ đầu tháng."""
    today = today or timezone.localdate()
    start = today.replace(day=1)
    for _ in range(11):
        start = (start - timedelta(days=1)).replace(day=1)
    return start, today


def _bounds(date_from: date, date_to: date) -> tuple[datetime, datetime]:
    tz = timezone.get_current_timezone()
    return (
        timezone.make_aware(datetime.combine(date_from, time.min), tz),
        timezone.make_aware(datetime.combine(date_to + timedelta(days=1), time.min), tz),
    )


def _month(moment) -> str:
    return f"{timezone.localtime(moment):%Y-%m}" if isinstance(moment, datetime) else f"{moment:%Y-%m}"


def _months(date_from: date, date_to: date) -> list[str]:
    months, cursor = [], date_from.replace(day=1)
    while cursor <= date_to:
        months.append(f"{cursor:%Y-%m}")
        cursor = (cursor + timedelta(days=32)).replace(day=1)
    return months


def _money_events(date_from: date, date_to: date):
    """(thời điểm, khoản, số tiền) cho mọi khoản tiền của mảng thuê trong kỳ báo cáo."""
    start, end = _bounds(date_from, date_to)
    paid = Transaction.objects.filter(
        status=Transaction.TransactionStatus.SUCCESS,
        transaction_date__gte=start,
        transaction_date__lt=end,
        rental_contract__isnull=False,
    ).select_related("rental_contract__rental_order").prefetch_related("rental_contract__rental_order__details", "rental_contract__transactions")
    for payment in paid:
        when = payment.transaction_date
        if payment.transaction_type == TType.RENTAL_DEPOSIT:
            first = first_payment_for(payment.rental_contract.rental_order)
            yield when, "deposits_received", first.deposit
            yield when, "first_rent", first.rent
            yield when, "delivery_fees", first.delivery_fee
        elif payment.transaction_type == TType.RENTAL_INVOICE:
            yield when, "monthly_invoices", payment.amount
        elif payment.transaction_type == TType.RENTAL_RECURRING:
            yield when, "extensions", payment.amount
        elif payment.transaction_type == TType.RENTAL_BUYOUT:
            yield when, "buyouts", payment.amount
        # RENTAL_SETTLEMENT: khách trả phần thiếu khi quyết toán, đã tính ở bồi thường/nợ thuê bên dưới.

    deposit_buyouts = RentalBuyout.objects.filter(
        status=RentalBuyout.Status.COMPLETED,
        payment_choice=RentalBuyout.PaymentChoice.DEPOSIT,
        completed_at__gte=start,
        completed_at__lt=end,
    )
    for buyout in deposit_buyouts:
        yield buyout.completed_at, "buyouts", buyout.amount

    for settlement in DepositSettlement.objects.filter(created_at__gte=start, created_at__lt=end):
        yield settlement.created_at, "compensation", settlement.compensation_amount
        yield settlement.created_at, "rent_from_deposit", settlement.rent_owed

    refunds = Refund.objects.filter(
        status=Refund.RefundStatus.COMPLETED,
        processed_at__gte=start,
        processed_at__lt=end,
        settlement__isnull=False,
    )
    for refund in refunds:
        yield refund.processed_at, "deposits_refunded", refund.amount


def build_report(date_from: date, date_to: date) -> dict:
    totals = defaultdict(lambda: ZERO)
    by_month = {month: defaultdict(lambda: ZERO) for month in _months(date_from, date_to)}
    for when, key, amount in _money_events(date_from, date_to):
        amount = Decimal(amount or 0)
        totals[key] += amount
        month = _month(when)
        if month in by_month:
            by_month[month][key] += amount

    revenue_keys = [key for key, _label in REVENUE_KEYS]
    revenue = sum((totals[key] for key in revenue_keys), ZERO)
    start, end = _bounds(date_from, date_to)
    today = timezone.localdate()

    orders = RentalOrder.objects.filter(created_at__gte=start, created_at__lt=end)
    contracts = RentalContract.objects.exclude(status=RentalContract.ContractStatus.DRAFT)
    overdue = RentalInvoice.objects.filter(status=RentalInvoice.Status.ISSUED, due_date__lt=today)
    top_plants = (
        RentalOrderDetail.objects.filter(rental_order__in=orders.exclude(status=RentalOrder.RentalStatus.CANCELLED))
        .values("plant_detail__plant__name", "plant_detail__size")
        .annotate(quantity=Sum("quantity"), orders=Count("rental_order", distinct=True))
        .order_by("-quantity")[:10]
    )
    started = (
        contracts.filter(start_date__gte=date_from, start_date__lte=date_to)
        .select_related("rental_order")
        .order_by("start_date")
    )

    order_counts = orders.aggregate(
        total=Count("id"),
        cancelled=Count("id", filter=Q(status=RentalOrder.RentalStatus.CANCELLED)),
    )
    contract_counts = contracts.aggregate(
        active=Count("id", filter=Q(status=RentalContract.ContractStatus.ACTIVE)),
        settling=Count("id", filter=Q(status=RentalContract.ContractStatus.SETTLING)),
        completed=Count("id", filter=Q(status=RentalContract.ContractStatus.COMPLETED)),
        terminated_for_debt=Count("id", filter=Q(terminated_for_debt_at__isnull=False)),
    )
    asset_counts = PlantAsset.objects.aggregate(
        on_rent=Count("id", filter=Q(status=PlantAsset.AssetStatus.RENTED)),
        sold=Count("id", filter=Q(status=PlantAsset.AssetStatus.SOLD)),
    )
    overdue_totals = overdue.aggregate(count=Count("id"), amount=Sum("amount"))
    started = list(started)

    return {
        "date_from": date_from,
        "date_to": date_to,
        "revenue_total": revenue,
        "revenue": [{"key": key, "label": label, "amount": totals[key]} for key, label in REVENUE_KEYS],
        "deposits": [{"key": key, "label": label, "amount": totals[key]} for key, label in DEPOSIT_KEYS],
        "monthly": [
            {
                "month": month,
                **{key: values[key] for key, _label in REVENUE_KEYS + DEPOSIT_KEYS},
                "revenue": sum((values[key] for key in revenue_keys), ZERO),
            }
            for month, values in by_month.items()
        ],
        "operations": {
            "new_requests": order_counts["total"],
            "cancelled_requests": order_counts["cancelled"],
            "contracts_started": len(started),
            "contracts_active": contract_counts["active"],
            "contracts_settling": contract_counts["settling"],
            "contracts_completed": contract_counts["completed"],
            "contracts_terminated_for_debt": contract_counts["terminated_for_debt"],
            "plants_on_rent": asset_counts["on_rent"],
            "plants_sold": asset_counts["sold"],
            "overdue_invoices": overdue_totals["count"],
            "overdue_amount": overdue_totals["amount"] or ZERO,
        },
        "top_plants": [
            {
                "plant_name": row["plant_detail__plant__name"],
                "size": row["plant_detail__size"],
                "quantity": row["quantity"],
                "orders": row["orders"],
            }
            for row in top_plants
        ],
        "contracts": [
            {
                "contract_code": contract.contract_code,
                "order_code": contract.rental_order.order_code,
                "customer": contract.rental_order.recipient_name,
                "start_date": contract.start_date,
                "end_date": contract.end_date,
                "payment_plan": contract.rental_order.get_payment_plan_display(),
                "status": contract.get_status_display(),
                "total_value": contract.total_value,
                "deposit": contract.rental_order.deposit_amount,
            }
            for contract in started
        ],
        "overdue": [
            {
                "invoice_code": invoice.invoice_code,
                "contract_code": invoice.contract.contract_code,
                "customer": invoice.contract.rental_order.recipient_name,
                "phone": invoice.contract.rental_order.recipient_phone,
                "due_date": invoice.due_date,
                "days_overdue": (today - invoice.due_date).days,
                "amount": invoice.amount,
            }
            for invoice in overdue.select_related("contract__rental_order").order_by("due_date")
        ],
    }


OPERATION_LABELS = [
    ("new_requests", "Yêu cầu thuê mới"),
    ("cancelled_requests", "Yêu cầu bị hủy"),
    ("contracts_started", "Hợp đồng bắt đầu trong kỳ"),
    ("contracts_active", "Hợp đồng đang hiệu lực (hiện tại)"),
    ("contracts_settling", "Hợp đồng đang quyết toán (hiện tại)"),
    ("contracts_completed", "Hợp đồng đã thanh lý (lũy kế)"),
    ("contracts_terminated_for_debt", "Hợp đồng chấm dứt do nợ (lũy kế)"),
    ("plants_on_rent", "Cây đang cho thuê (hiện tại)"),
    ("plants_sold", "Cây đã bán cho khách thuê (lũy kế)"),
    ("overdue_invoices", "Hóa đơn tháng quá hạn (hiện tại)"),
    ("overdue_amount", "Tiền hóa đơn quá hạn (hiện tại)"),
]


def export_excel(report: dict) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    money = '#,##0" đ"'
    bold = Font(bold=True)
    header_fill = PatternFill("solid", fgColor="E8F3EC")

    def sheet(book, title, headers, rows, money_cols=(), widths=None):
        ws = book.create_sheet(title)
        ws.append(headers)
        for cell in ws[1]:
            cell.font = bold
            cell.fill = header_fill
            cell.alignment = Alignment(wrap_text=True, vertical="center")
        for row in rows:
            ws.append(row)
        for col in money_cols:
            for cell in ws.iter_rows(min_row=2, min_col=col, max_col=col):
                cell[0].number_format = money
        for index, width in enumerate(widths or [], start=1):
            ws.column_dimensions[get_column_letter(index)].width = width
        ws.freeze_panes = "A2"
        return ws

    book = Workbook()
    book.remove(book.active)
    period = f"{report['date_from']:%d/%m/%Y} – {report['date_to']:%d/%m/%Y}"

    overview = sheet(
        book,
        "Tổng quan",
        ["Khoản", "Số tiền"],
        [[row["label"], row["amount"]] for row in report["revenue"]]
        + [["Tổng doanh thu cho thuê", report["revenue_total"]], [None, None]]
        + [[row["label"], row["amount"]] for row in report["deposits"]],
        money_cols=(2,),
        widths=[42, 20],
    )
    overview.insert_rows(1, 2)
    overview["A1"] = f"Báo cáo cho thuê cây · {period}"
    overview["A1"].font = Font(bold=True, size=14)
    total_row = 3 + len(report["revenue"]) + 1
    overview.cell(row=total_row, column=1).font = bold
    overview.cell(row=total_row, column=2).font = bold
    start = overview.max_row + 2
    overview.cell(row=start, column=1, value="Tình hình hợp đồng").font = bold
    for offset, (key, label) in enumerate(OPERATION_LABELS, start=1):
        overview.cell(row=start + offset, column=1, value=label)
        cell = overview.cell(row=start + offset, column=2, value=report["operations"][key])
        if key == "overdue_amount":
            cell.number_format = money

    month_keys = REVENUE_KEYS + DEPOSIT_KEYS
    sheet(
        book,
        "Theo tháng",
        ["Tháng"] + [label for _key, label in REVENUE_KEYS] + ["Tổng doanh thu"] + [label for _key, label in DEPOSIT_KEYS],
        [
            [row["month"]] + [row[key] for key, _l in REVENUE_KEYS] + [row["revenue"]] + [row[key] for key, _l in DEPOSIT_KEYS]
            for row in report["monthly"]
        ],
        money_cols=range(2, len(month_keys) + 3),
        widths=[10] + [18] * (len(month_keys) + 1),
    )
    sheet(
        book,
        "Hợp đồng",
        ["Mã hợp đồng", "Mã đơn", "Khách", "Bắt đầu", "Kết thúc", "Hình thức trả", "Trạng thái", "Tiền thuê", "Cọc"],
        [
            [c["contract_code"], c["order_code"], c["customer"], c["start_date"], c["end_date"], c["payment_plan"],
             c["status"], c["total_value"], c["deposit"]]
            for c in report["contracts"]
        ],
        money_cols=(8, 9),
        widths=[22, 22, 24, 12, 12, 18, 26, 16, 16],
    )
    sheet(
        book,
        "Hóa đơn quá hạn",
        ["Mã hóa đơn", "Hợp đồng", "Khách", "Điện thoại", "Hạn trả", "Số ngày quá hạn", "Số tiền"],
        [
            [i["invoice_code"], i["contract_code"], i["customer"], i["phone"], i["due_date"], i["days_overdue"], i["amount"]]
            for i in report["overdue"]
        ],
        money_cols=(7,),
        widths=[26, 22, 24, 14, 12, 16, 16],
    )
    sheet(
        book,
        "Cây thuê nhiều",
        ["Cây", "Kích thước", "Số cây", "Số đơn"],
        [[p["plant_name"], p["size"], p["quantity"], p["orders"]] for p in report["top_plants"]],
        widths=[32, 12, 10, 10],
    )
    for ws in book.worksheets:
        for row in ws.iter_rows():
            for cell in row:
                if isinstance(cell.value, date):
                    cell.number_format = "DD/MM/YYYY"

    buffer = BytesIO()
    book.save(buffer)
    return buffer.getvalue()
