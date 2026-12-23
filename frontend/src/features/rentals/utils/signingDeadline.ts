import { nowMs } from "@/utils/clock";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Thời gian còn lại để ký, ví dụ "2 ngày 5 giờ". Trả về `undefined` khi đã quá hạn. */
export function signingTimeLeft(deadline: string, now = nowMs()): string | undefined {
  const left = new Date(deadline).getTime() - now;
  if (!(left > 0)) return undefined;
  const days = Math.floor(left / DAY);
  const hours = Math.floor((left % DAY) / HOUR);
  if (days) return hours ? `${days} ngày ${hours} giờ` : `${days} ngày`;
  if (hours) return `${hours} giờ`;
  return `${Math.max(1, Math.floor(left / MINUTE))} phút`;
}
