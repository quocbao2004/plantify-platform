import calendar
from datetime import date, datetime, timedelta


def calculate_rental_duration_days(start_at: datetime, end_at: datetime) -> int:
    """Calculate inclusive duration in days between two datetimes."""
    if not start_at or not end_at or end_at <= start_at:
        return 0
    delta = end_at - start_at
    return max(1, delta.days)


def rental_end_date(start: date, months: int) -> date:
    """Last day of the term: a one-month rental from 01/01 ends on 31/01."""
    month_index = start.month - 1 + months
    year, month = start.year + month_index // 12, month_index % 12 + 1
    day = min(start.day, calendar.monthrange(year, month)[1])
    return date(year, month, day) - timedelta(days=1)


def split_rental_term(start: date, end: date) -> tuple[int, int]:
    """Full months and remaining days of a term; both the first and the last day count."""
    months = (end.year - start.year) * 12 + end.month - start.month + 1
    while months > 0 and rental_end_date(start, months) > end:
        months -= 1
    return months, (end - rental_end_date(start, months)).days


def format_rental_term(start: date, end: date) -> str:
    if end < start:
        return ""
    months, days = split_rental_term(start, end)
    parts = (f"{months} tháng" if months else "", f"{days} ngày" if days else "")
    return " ".join(part for part in parts if part)
