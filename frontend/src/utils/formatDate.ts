import { nowDate } from "./clock";

/** "2027-01-31" -> "31/01/2027". Không qua Date để tránh lệch ngày theo múi giờ. */
export function formatDateOnly(value: string | null | undefined): string {
  return value ? value.slice(0, 10).split("-").reverse().join("/") : "";
}

/** Ngày giờ theo múi giờ Việt Nam, ví dụ "18:05 18/12/2026". */
export function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** Ngày hôm nay theo giờ của máy, dùng cho ô nhập ngày. */
export function todayInputValue(now = nowDate()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}
