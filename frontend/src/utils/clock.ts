/**
 * Giờ của hệ thống theo máy chủ. Ở chế độ demo, quản lý có thể tua ngày; mọi chỗ tính
 * "hôm nay", "còn bao lâu" trên giao diện dùng giờ này để khớp với máy chủ.
 */
let offsetMs = 0;

export function setClockOffset(ms: number) {
  offsetMs = ms;
}

export function nowMs(): number {
  return Date.now() + offsetMs;
}

export function nowDate(): Date {
  return new Date(nowMs());
}
