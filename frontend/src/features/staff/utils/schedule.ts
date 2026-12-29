import { LABELS } from "@/constants/labels";
import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { ADMIN_SHIPMENT_STATUS_CONFIG } from "@/features/admin/constants/shipping";
import { MAINTENANCE_STATUS_CONFIG, MAINTENANCE_TYPE_LABELS } from "@/features/admin/constants/maintenance";
import type { ScheduleItem } from "../types/schedule";

export function scheduleTypeLabel(item: ScheduleItem): string {
  return item.kind === "CARE" ? MAINTENANCE_TYPE_LABELS[item.type] : LABELS.staff.SHIP_TYPES[item.type];
}

export function scheduleStatus(item: ScheduleItem): { label: string; variant: BadgeVariant; dotColor: string } {
  return item.kind === "CARE" ? MAINTENANCE_STATUS_CONFIG[item.status] : ADMIN_SHIPMENT_STATUS_CONFIG[item.status];
}

/** "2026-12-28" -> "Thứ Hai". */
export function weekdayLabel(day: string): string {
  return LABELS.staff.WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];
}

/** "2026-12-28" -> "28/12". */
export function dayMonth(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

/** Cộng ngày trên chuỗi "YYYY-MM-DD", tính theo UTC để không lệch vì múi giờ. */
export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

interface JobTone {
  /** Nền và viền của thẻ việc. */
  card: string;
  /** Màu chữ của tên việc và giờ hẹn. */
  text: string;
  swatch: string;
}

const CARE: JobTone = { card: "border-[#dcefe2] bg-[#dcefe2]", text: "text-[#1c5a3c]", swatch: "border-[#1c5a3c] bg-[#dcefe2]" };
const GIVE: JobTone = { card: "border-[#e1ecf8] bg-[#e1ecf8]", text: "text-[#1b4a80]", swatch: "border-[#1b4a80] bg-[#e1ecf8]" };
const TAKE_BACK: JobTone = { card: "border-[#fbeccb] bg-[#fbeccb]", text: "text-[#744600]", swatch: "border-[#744600] bg-[#fbeccb]" };
const SWAP: JobTone = { card: "border-[#ece4f7] bg-[#ece4f7]", text: "text-[#583788]", swatch: "border-[#583788] bg-[#ece4f7]" };

const SHIPMENT_TONES = { PURCHASE: GIVE, DELIVERY: GIVE, RETURN: TAKE_BACK, REPLACEMENT: SWAP };

export const JOB_LEGEND = [
  { label: LABELS.staff.SCHEDULE_KIND_CARE, swatch: CARE.swatch },
  { label: LABELS.staff.SCHEDULE_KIND_GIVE, swatch: GIVE.swatch },
  { label: LABELS.staff.SCHEDULE_KIND_TAKE_BACK, swatch: TAKE_BACK.swatch },
  { label: LABELS.staff.SCHEDULE_KIND_SWAP, swatch: SWAP.swatch },
];

/** Màu theo loại việc; việc đã xong nền trắng, việc trễ hẹn viền đỏ. */
export function jobTone(item: ScheduleItem): Pick<JobTone, "card" | "text"> {
  const tone = item.kind === "CARE" ? CARE : SHIPMENT_TONES[item.type];
  if (item.status === "COMPLETED" || item.status === "DELIVERED") {
    return { card: "border-surface-300 bg-white", text: tone.text };
  }
  return item.overdue ? { card: tone.card.replace(/^\S+/, "border-red-700"), text: tone.text } : tone;
}

/** Trạng thái đáng chú ý trên thẻ; việc còn chờ đến giờ thì để trống. */
export function jobNote(item: ScheduleItem): { label: string; className: string } | null {
  if (item.overdue) return { label: LABELS.staff.SCHEDULE_OVERDUE, className: "text-red-700" };
  if (item.editable) return null;
  return { label: scheduleStatus(item).label, className: "text-surface-600" };
}
