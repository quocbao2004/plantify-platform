import { todayInputValue } from "@/utils";

const toDate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

/** Cộng ngày vào giá trị của ô nhập ngày (yyyy-mm-dd). */
export function addDays(value: string, days: number): string {
  const date = toDate(value);
  date.setDate(date.getDate() + days);
  return todayInputValue(date);
}

/** Ngày cuối của kỳ thuê tròn tháng, khớp với máy chủ: thuê 1 tháng từ 01/01 thì hết ngày 31/01. */
export function rentalEndDate(start: string, months: number): string {
  const from = toDate(start);
  const lastDayOfMonth = new Date(from.getFullYear(), from.getMonth() + months + 1, 0).getDate();
  const day = Math.min(from.getDate(), lastDayOfMonth);
  return todayInputValue(new Date(from.getFullYear(), from.getMonth() + months, day - 1));
}
