import type { ReactNode } from "react";
import { ArrowRight, Clock } from "lucide-react";
import { BadgeCommon, LinkCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { rentalStatusOf } from "@/features/rentals/constants";
import type { CustomerRentalOrder } from "@/features/rentals/types";
import { signingTimeLeft } from "@/features/rentals/utils/signingDeadline";
import { cn, formatCurrencyVND, formatDateOnly, formatDateTime } from "@/utils";
import type { AccountTodo } from "../api/accountApi";
import { CUSTOMER_STAGES, customerNextStep, customerStage } from "../utils/customerNextStep";
import { rentalDetailPath, todoLink } from "../utils/todoLink";

const T = LABELS.account;

export const money = (value: string | number) => formatCurrencyVND(Number(value));

/** "2026-12-28" là hạn theo ngày; có giờ thì kèm thời gian còn lại. */
export function deadlineText(deadline: string): string {
  if (deadline.length <= 10) return T.DEADLINE(formatDateOnly(deadline));
  const left = signingTimeLeft(deadline);
  return `${T.DEADLINE(formatDateTime(deadline))} · ${left ? T.TIME_LEFT(left) : T.OVERDUE}`;
}

export function StatTile({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-surface-200/80 bg-white p-4">
      <p className="text-xs text-surface-500">{label}</p>
      <p className="mt-1 text-lg font-bold text-surface-900">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-surface-500">{hint}</p> : null}
    </div>
  );
}

export function PageHeading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-surface-200 pb-4">
      <div>
        <h1 className="font-serif text-2xl font-bold tracking-tight text-surface-900">{title}</h1>
        {description ? <p className="mt-1 text-sm text-surface-500">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** Một việc cần làm: tên việc, hạn, số tiền và đúng một nút chính. */
export function TodoItem({ todo }: { todo: AccountTodo }) {
  const text = T.TODOS[todo.kind];
  const code = todo.label && todo.kind === "PAY_INVOICE" ? todo.label : todo.contract_code || todo.order_code;
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-2xl border border-surface-200/80 bg-white p-4 sm:flex-nowrap">
      <div className="min-w-0 flex-1 basis-full sm:basis-auto">
        <p className="break-words font-medium text-surface-900">{text.title(code)}</p>
        <p className="mt-0.5 text-xs text-surface-500">{text.hint}</p>
        {todo.deadline ? (
          <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-amber-700">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {deadlineText(todo.deadline)}
          </p>
        ) : null}
      </div>
      {todo.amount ? <p className="ml-auto shrink-0 font-semibold text-surface-900 sm:ml-0">{money(todo.amount)}</p> : null}
      <LinkCommon to={todoLink(todo)} variant="primary" size="sm" className="shrink-0">
        {text.action}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </LinkCommon>
    </li>
  );
}

/** Thanh 7 chặng của đơn thuê, mỗi chặng một đoạn. */
export function StageBar({ order, showLabels = false }: { order: CustomerRentalOrder; showLabels?: boolean }) {
  const current = CUSTOMER_STAGES.indexOf(customerStage(order));
  const finished = order.status === "COMPLETED";
  const cancelled = order.status === "CANCELLED";
  return (
    <ol className={cn("grid grid-cols-7 gap-1", showLabels && "gap-1.5")} aria-label={LABELS.account.NEXT.HEADING}>
      {CUSTOMER_STAGES.map((stage, index) => {
        // Đơn hủy không biết dừng ở chặng nào: để xám cả thanh, chỉ chặng cuối màu đỏ.
        const done = !cancelled && (finished || index < current);
        const active = index === current && !finished;
        return (
          <li key={stage} aria-current={active ? "step" : undefined} className="min-w-0">
            <span
              className={cn(
                "block h-1.5 rounded-full",
                done ? "bg-brand" : active ? (cancelled ? "bg-rose-400" : "bg-brand/50") : "bg-surface-200",
              )}
            />
            {showLabels ? (
              <span
                className={cn(
                  "mt-1.5 block truncate text-[11px]",
                  active ? "font-semibold text-surface-900" : done ? "text-brand" : "text-surface-400",
                )}
              >
                {stage === "finish" && cancelled ? LABELS.account.NEXT.STEPS.CANCELLED.title : T.STAGES[stage]}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

/** Một đơn thuê trong danh sách: cây, thời hạn, trạng thái, bước kế tiếp và một nút. */
export function RentalRow({ order }: { order: CustomerRentalOrder }) {
  const step = customerNextStep(order);
  const status = rentalStatusOf(order);
  const names = order.details.slice(0, 2).map((line) => line.plant_name).join(", ");
  const more = order.details.length - 2;
  const image = order.details.find((line) => line.image)?.image;
  const stepText = T.NEXT.STEPS[step.key];
  const yours = step.actor === "you";
  return (
    <li className="space-y-3 rounded-2xl border border-surface-200/80 bg-white p-4">
      <div className="flex items-center gap-3">
        {image ? (
          <img src={image} alt="" className="h-12 w-12 shrink-0 rounded-xl border border-surface-200 object-cover" />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-surface-900">{T.RENTALS.PLANTS(names, more)}</p>
          <p className="text-xs text-surface-500">
            <span className="font-mono">{order.contract?.contract_code || order.order_code}</span> ·{" "}
            {formatDateOnly(order.start_date)} - {formatDateOnly(order.end_date)}
          </p>
        </div>
        <BadgeCommon variant={status.variant} size="sm" dot dotColor={status.dotColor} className="hidden sm:inline-flex">
          {status.label}
        </BadgeCommon>
      </div>
      <StageBar order={order} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={cn("text-sm", yours ? "font-medium text-amber-700" : "text-surface-600")}>
          {yours ? `${T.NEXT.YOU}: ` : ""}
          {stepText.title}
          {step.deadline ? <span className="ml-1 text-xs font-normal">· {deadlineText(step.deadline)}</span> : null}
        </p>
        <LinkCommon
          to={rentalDetailPath(order.id, yours ? step.tab : undefined)}
          variant={yours ? "primary" : "outline"}
          size="sm"
        >
          {yours ? T.NEXT.STEPS[step.key].title : T.RENTALS.DETAIL}
        </LinkCommon>
      </div>
    </li>
  );
}
