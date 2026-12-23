import { LABELS } from "@/constants/labels";
import type { ContractClosing, PlantDamageReport } from "@/features/admin/types";
import { formatCurrencyVND, formatDateOnly, formatDateTime } from "@/utils";

/**
 * Các bước của một việc kéo dài nhiều ngày, ghi rõ ai làm và đang tới đâu.
 * Dùng chung cho khách, nhân viên và quản lý để cả ba nhìn cùng một tiến trình.
 */
export type FlowState = "done" | "current" | "upcoming" | "skipped";
export type FlowRole = "STAFF" | "MANAGER" | "CUSTOMER" | "SYSTEM";

export interface FlowStep {
  key: string;
  title: string;
  role: FlowRole;
  state: FlowState;
  note?: string;
}

const D = LABELS.flow.DAMAGE;
const C = LABELS.flow.CLOSING;
const ASSESS_HOURS = 48;
const money = (value: string | number | null | undefined) => formatCurrencyVND(Number(value ?? 0));

/** Cây hư: phát hiện → cửa hàng kiểm tra (48 giờ) → đổi cây → bồi thường. */
export function damageSteps(report: PlantDamageReport): FlowStep[] {
  const assessed = report.status !== "PENDING_REVIEW";
  const assessDue = new Date(new Date(report.created_at).getTime() + ASSESS_HOURS * 3_600_000).toISOString();
  const willReplace = !report.at_return && (report.status === "REPLACING" || Boolean(report.replacement_asset_code));
  const compensation = report.compensation_status;

  const replace: FlowStep = {
    key: "replace",
    title: D.REPLACE,
    role: "STAFF",
    state: !assessed ? "upcoming" : report.replaced_at ? "done" : willReplace ? "current" : "skipped",
    note: report.replaced_at
      ? D.REPLACE_DONE(report.replacement_asset_code)
      : willReplace && report.replacement_date
        ? D.REPLACE_NOTE(report.replacement_asset_code, formatDateOnly(report.replacement_date))
        : undefined,
  };
  const compensate: FlowStep = {
    key: "compensate",
    title: D.COMPENSATE,
    role: compensation === "DISPUTED" ? "MANAGER" : "CUSTOMER",
    state: !assessed
      ? "upcoming"
      : compensation === "NONE"
        ? "skipped"
        : compensation === "PENDING" || compensation === "DISPUTED"
          ? "current"
          : "done",
    note: !assessed
      ? undefined
      : compensation === "NONE"
        ? D.COMPENSATE_NONE
        : compensation === "PENDING"
          ? D.COMPENSATE_OPEN(money(report.compensation_amount), formatDateTime(report.complaint_deadline ?? ""))
          : compensation === "DISPUTED"
            ? D.COMPENSATE_DISPUTED(money(report.compensation_amount))
            : compensation === "ACCEPTED"
              ? D.COMPENSATE_ACCEPTED(money(report.compensation_amount))
              : D.COMPENSATE_WAIVED,
  };

  return [
    {
      key: "reported",
      title: D.REPORTED,
      role: "STAFF",
      state: "done",
      note: D.REPORTED_NOTE(formatDateTime(report.created_at), report.at_return),
    },
    {
      key: "assess",
      title: D.ASSESS,
      role: "MANAGER",
      state: assessed ? "done" : "current",
      note: assessed
        ? [report.cause_display, report.severity_display].filter(Boolean).join(" · ")
        : D.ASSESS_DUE(formatDateTime(assessDue)),
    },
    replace,
    compensate,
  ];
}

/**
 * Kết thúc thuê: hết hạn → thu hồi cây → khách xác nhận biên bản → quyết toán cọc → hoàn cọc / trả phần thiếu.
 * `settling`: hợp đồng đã sang quyết toán; khi đó không có biên bản nghĩa là khách đã mua lại hết cây (BR-22).
 */
export function closingSteps(
  endDate: string | null | undefined,
  closing: ContractClosing,
  settling: boolean,
): FlowStep[] {
  const { recall, return_record: record, settlement } = closing;
  const boughtOut = settling && !record;
  const recordDone = Boolean(record) && record?.status !== "PENDING" && record?.status !== "DISPUTED";

  const finish: FlowStep =
    settlement?.status === "AWAITING_PAYMENT"
      ? {
          key: "finish",
          title: C.FINISH_PAY,
          role: "CUSTOMER",
          state: "current",
          note: C.FINISH_PAY_NOTE(money(settlement.amount_due)),
        }
      : {
          key: "finish",
          title: C.FINISH,
          role: "MANAGER",
          state: settlement?.status === "COMPLETED" ? "done" : settlement ? "current" : "upcoming",
          note:
            settlement?.status === "COMPLETED"
              ? C.FINISH_DONE
              : settlement
                ? C.FINISH_REFUND(money(settlement.refund_amount), formatDateOnly(settlement.refund_due_date))
                : undefined,
        };

  return [
    {
      key: "expired",
      title: C.EXPIRED,
      role: "SYSTEM",
      state: "done",
      note: endDate ? formatDateOnly(endDate) : undefined,
    },
    {
      key: "collect",
      title: boughtOut ? C.BUYOUT : C.COLLECT,
      role: "STAFF",
      state: boughtOut || record ? "done" : "current",
      note: record
        ? C.COLLECT_DONE(formatDateOnly(record.created_at))
        : recall?.scheduled_date
          ? C.COLLECT_NOTE(formatDateTime(recall.scheduled_date), recall.staff_name)
          : undefined,
    },
    {
      key: "confirm",
      title: C.CONFIRM,
      role: record?.status === "DISPUTED" ? "MANAGER" : "CUSTOMER",
      state: boughtOut ? "skipped" : recordDone ? "done" : record ? "current" : "upcoming",
      note:
        record?.status === "PENDING"
          ? C.CONFIRM_DUE(formatDateTime(record.confirm_deadline))
          : record?.status === "DISPUTED"
            ? C.CONFIRM_DISPUTED
            : undefined,
    },
    {
      key: "settle",
      title: C.SETTLE,
      role: "MANAGER",
      state: settlement ? "done" : recordDone || boughtOut ? "current" : "upcoming",
      note: settlement ? undefined : C.SETTLE_NOTE,
    },
    finish,
  ];
}
