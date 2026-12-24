import { Clock } from "lucide-react";
import { StepBarCommon } from "@/components/common/StepBarCommon";
import { LABELS } from "@/constants/labels";
import { cn, formatDateOnly, formatDateTime } from "@/utils";
import type { AdminRentalOrder } from "../types";
import {
  RENTAL_STAGES,
  rentalNextStep,
  rentalStage,
  type NextStep,
  type NextStepActor,
} from "../utils/rentalNextStep";

const T = LABELS.rentalNextStep;

const ACTOR_STYLE: Record<NextStepActor, string> = {
  admin: "border-brand/40 bg-brand/5",
  customer: "border-sky-200 bg-sky-50",
  staff: "border-violet-200 bg-violet-50",
  system: "border-surface-200 bg-surface-50",
  done: "border-surface-200 bg-surface-50",
};

const ACTOR_TEXT: Record<NextStepActor, string> = {
  admin: "text-brand",
  customer: "text-sky-700",
  staff: "text-violet-700",
  system: "text-surface-600",
  done: "text-surface-500",
};

/** Thanh các chặng của đơn thuê phía quản lý. */
export function RentalProgress({ order }: { order: AdminRentalOrder }) {
  return (
    <StepBarCommon
      label={T.HEADING}
      steps={RENTAL_STAGES.map((stage) => ({ key: stage, label: T.STAGES[stage] }))}
      current={order.status === "COMPLETED" ? RENTAL_STAGES.length : RENTAL_STAGES.indexOf(rentalStage(order))}
      cancelledLabel={order.status === "CANCELLED" ? T.STEPS.CANCELLED.title : undefined}
    />
  );
}

/** Khung "Bước tiếp theo": ai phải làm gì, hạn tới khi nào. */
export function NextStepCallout({ step }: { step: NextStep }) {
  const text = T.STEPS[step.key];
  return (
    <section
      className={cn("rounded-xl border p-4", ACTOR_STYLE[step.actor])}
      aria-label={T.HEADING}
      data-testid="rental-next-step"
    >
      <p className={cn("text-xs font-semibold uppercase tracking-wide", ACTOR_TEXT[step.actor])}>
        {T.HEADING} · {T.ACTOR[step.actor]}
      </p>
      <p className="mt-1 font-semibold text-surface-900">{text.title}</p>
      <p className="mt-1 text-surface-600">{text.detail}</p>
      {step.deadline || step.date ? (
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-surface-700">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          {step.deadline ? T.DEADLINE(formatDateTime(step.deadline)) : T.SCHEDULED(formatDateOnly(step.date))}
        </p>
      ) : null}
    </section>
  );
}

/** Dòng ngắn trong bảng: việc kế tiếp, tô đậm khi là việc của quản lý. */
export function NextStepHint({ order }: { order: AdminRentalOrder }) {
  const step = rentalNextStep(order);
  const label = T.STEPS[step.key].short;
  if (!label) return null;
  return (
    <span className={cn("text-xs", step.actor === "admin" ? "font-semibold text-brand" : "text-surface-500")}>
      → {label}
    </span>
  );
}
