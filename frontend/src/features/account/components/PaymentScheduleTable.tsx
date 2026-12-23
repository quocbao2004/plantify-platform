import { useQuery } from "@tanstack/react-query";
import { BadgeCommon, ButtonCommon } from "@/components/common";
import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { LABELS } from "@/constants/labels";
import { cn, formatDateOnly, formatDateTime } from "@/utils";
import { paymentScheduleApi, type ScheduleItem, type ScheduleStatus } from "../api/accountApi";
import { StatTile, money } from "./AccountParts";

const T = LABELS.account.SCHEDULE;

const VARIANT: Record<ScheduleStatus, BadgeVariant> = {
  PAID: "success",
  DUE: "warning",
  OVERDUE: "error",
  UPCOMING: "neutral",
  ON_DELIVERY: "info",
  REFUND: "info",
};

/** "2026-12-28" hoặc thời điểm đầy đủ: hạn theo ngày thì chỉ in ngày. */
const dueText = (value: string | null) => {
  if (!value) return T.AFTER_SIGNING;
  return value.length <= 10 ? formatDateOnly(value) : formatDateTime(value);
};

function itemTitle(item: ScheduleItem) {
  if (item.kind === "INVOICE") return T.KINDS.INVOICE(item.period ?? 0);
  if (item.kind === "EXTENSION") return T.KINDS.EXTENSION(item.note);
  return T.KINDS[item.kind];
}

function itemDetail(item: ScheduleItem) {
  if (item.kind === "FIRST" && item.breakdown) {
    const { deposit, rent, delivery_fee: fee } = item.breakdown;
    return T.FIRST_DETAIL(money(deposit), money(rent), money(fee));
  }
  if (item.kind === "DEPOSIT_REFUND") return T.REFUND_DETAIL;
  if (item.period_start && item.period_end) {
    return T.PERIOD(formatDateOnly(item.period_start), formatDateOnly(item.period_end));
  }
  return "";
}

/** Nơi trả khoản đang đến hạn: lần đầu ở tab Tổng quan, gia hạn ở tab Gia hạn; hóa đơn tháng trả ngay bên dưới bảng. */
const PAY_TAB: Partial<Record<ScheduleItem["kind"], string>> = { FIRST: "overview", EXTENSION: "extend" };

interface Props {
  orderId: string;
  onOpenTab: (tab: string) => void;
}

export function PaymentScheduleTable({ orderId, onOpenTab }: Props) {
  const schedule = useQuery({
    queryKey: ["user-rentals", "schedule", orderId],
    queryFn: () => paymentScheduleApi.get(orderId),
    meta: { silentError: true },
  });

  if (schedule.isError) return <p role="alert" className="text-sm text-rose-700">{T.LOAD_ERROR}</p>;
  if (!schedule.data) return <p role="status" className="text-sm text-surface-500">{LABELS.common.LOADING_DATA}</p>;
  const { items, paid_total, remaining_total, payment_plan } = schedule.data;
  if (!items.length) return <p className="text-sm text-surface-500">{T.EMPTY}</p>;

  return (
    <section aria-label={T.TITLE} className="space-y-4" data-testid="payment-schedule">
      <div>
        <h2 className="text-base font-semibold text-surface-900">
          {T.TITLE} · {payment_plan === "MONTHLY" ? T.PLAN_MONTHLY : T.PLAN_PREPAID}
        </h2>
        <p className="mt-0.5 text-xs text-surface-500">{T.HINT}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <StatTile label={T.PAID} value={money(paid_total)} />
        <StatTile label={T.REMAINING} value={money(remaining_total)} />
      </div>
      <div className="overflow-x-auto rounded-2xl border border-surface-200/80 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-surface-50/70 text-left text-xs font-semibold uppercase tracking-wide text-surface-500">
            <tr>
              <th className="px-4 py-3">{T.COLS.ITEM}</th>
              <th className="px-4 py-3">{T.COLS.DUE}</th>
              <th className="px-4 py-3 text-right">{T.COLS.AMOUNT}</th>
              <th className="px-4 py-3">{T.COLS.STATUS}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-100">
            {items.map((item, index) => {
              const payTab = PAY_TAB[item.kind];
              const payable = (item.status === "DUE" || item.status === "OVERDUE") && payTab;
              return (
                <tr
                  key={`${item.kind}-${item.period ?? index}`}
                  className={cn(
                    "align-top",
                    (item.status === "DUE" || item.status === "OVERDUE") && "bg-amber-50/50",
                  )}
                >
                  <td className="px-4 py-3">
                    <p className="font-medium text-surface-900">{itemTitle(item)}</p>
                    <p className="mt-0.5 text-xs text-surface-500">{itemDetail(item)}</p>
                    {item.code ? <p className="font-mono text-[11px] text-surface-400">{item.code}</p> : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-surface-700">
                    {item.status === "PAID" && item.paid_at
                      ? T.PAID_ON(formatDateOnly(item.paid_at))
                      : dueText(item.due_date)}
                  </td>
                  <td
                    className={cn(
                      "whitespace-nowrap px-4 py-3 text-right font-semibold",
                      item.status === "REFUND" ? "text-emerald-700" : "text-surface-900",
                    )}
                  >
                    {item.status === "REFUND" ? "+" : ""}
                    {money(item.amount)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <BadgeCommon variant={VARIANT[item.status]} size="sm" dot>
                        {T.STATUS[item.status]}
                      </BadgeCommon>
                      {payable ? (
                        <ButtonCommon size="sm" onClick={() => onOpenTab(payTab)}>
                          {T.PAY}
                        </ButtonCommon>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
