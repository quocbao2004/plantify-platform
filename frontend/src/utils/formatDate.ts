/** "2027-01-31" -> "31/01/2027". Không qua Date để tránh lệch ngày theo múi giờ. */
export function formatDateOnly(value: string | null | undefined): string {
  return value ? value.slice(0, 10).split("-").reverse().join("/") : "";
}

/** Ngày hôm nay theo giờ của máy, dùng cho ô nhập ngày. */
export function todayInputValue(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}
