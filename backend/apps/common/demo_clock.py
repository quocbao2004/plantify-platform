"""Đồng hồ demo: cho hệ thống "sống" ở một ngày khác ngày thật.

Dùng khi trình bày luận văn: các mốc thời gian của nghiệp vụ (hạn ký 3 ngày, 48 giờ xác nhận,
hóa đơn tháng, nhắc hết hạn...) xem được ngay bằng cách tua ngày, không phải chờ thật.

Mọi nghiệp vụ đọc giờ qua ``django.utils.timezone.now()`` (và ``localdate()`` gọi lại hàm này),
nên chỉ cần cộng một khoảng lệch ở đúng chỗ đó. Khoảng lệch lưu trong một file nhỏ để server web
và lịch chạy nền (hai tiến trình) cùng thấy một "hôm nay".

Chỉ tua được khi DEMO_MODE=True. Khi tắt, ``now()`` trả giờ thật như cũ.
Đăng nhập (JWT) tính bằng giờ thật nên tua ngày không làm khách bị đăng xuất.
"""

import json
import os
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path

from django.utils import timezone

ZERO = timedelta(0)
# Đọc lại file tối đa mỗi giây một lần: đủ nhanh để tiến trình khác thấy ngày mới.
REFRESH_SECONDS = 1.0

_real_now = timezone.now
_lock = threading.Lock()
_file: Path | None = None
_cached_offset = ZERO
_cached_mtime: float | None = None
_checked_at = 0.0
# Dùng trong lệnh tạo dữ liệu demo: đi qua từng ngày trong quá khứ, chỉ trong tiến trình đó.
_travel_offset: timedelta | None = None


def install(clock_file: Path | None) -> None:
    """Thay ``timezone.now`` bằng đồng hồ có khoảng lệch. Gọi trong settings, trước khi nạp model,
    để cả ``default=timezone.now`` của model cũng dùng đồng hồ này."""
    global _file
    _file = Path(clock_file) if clock_file else None
    timezone.now = now


def enabled() -> bool:
    return _file is not None


def real_now() -> datetime:
    return _real_now()


def now() -> datetime:
    return _real_now() + offset()


def offset() -> timedelta:
    if _travel_offset is not None:
        return _travel_offset
    if _file is None:
        return ZERO
    _refresh()
    return _cached_offset


def _refresh() -> None:
    global _cached_offset, _cached_mtime, _checked_at
    tick = time.monotonic()
    if tick - _checked_at < REFRESH_SECONDS:
        return
    with _lock:
        _checked_at = tick
        try:
            mtime = _file.stat().st_mtime
        except OSError:
            _cached_offset, _cached_mtime = ZERO, None
            return
        if mtime == _cached_mtime:
            return
        try:
            seconds = float(json.loads(_file.read_text(encoding="utf-8")).get("offset_seconds", 0))
        except (OSError, ValueError, AttributeError):
            seconds = 0
        _cached_offset, _cached_mtime = timedelta(seconds=seconds), mtime


def set_offset(value: timedelta) -> None:
    """Ghi khoảng lệch mới (ghi file tạm rồi đổi tên, để tiến trình khác không đọc phải file dở)."""
    global _cached_offset, _cached_mtime, _checked_at
    if _file is None:
        raise RuntimeError("Đồng hồ demo chưa bật (DEMO_MODE=False).")
    with _lock:
        if value == ZERO:
            _file.unlink(missing_ok=True)
        else:
            tmp = _file.with_suffix(".tmp")
            tmp.write_text(json.dumps({"offset_seconds": value.total_seconds()}), encoding="utf-8")
            os.replace(tmp, _file)
        _cached_offset, _cached_mtime, _checked_at = value, None, 0.0


def advance(days: int) -> None:
    set_offset(offset() + timedelta(days=days))


def reset() -> None:
    set_offset(ZERO)


@contextmanager
def travel_to(moment: datetime):
    """Tạm cho tiến trình này sống ở ``moment`` (giờ vẫn chạy tiếp từ đó). Dùng để tạo dữ liệu demo
    ở quá khứ bằng chính các hàm nghiệp vụ, thay vì ghi tay trạng thái."""
    global _travel_offset
    previous = _travel_offset
    _travel_offset = moment - _real_now()
    try:
        yield
    finally:
        _travel_offset = previous
