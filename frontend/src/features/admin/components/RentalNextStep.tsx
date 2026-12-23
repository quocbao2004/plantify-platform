import { ArrowRight, Check, Clock } from "lucide-react";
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

/** Thanh các chặng của đơn thuê: đã qua, đang ở, còn lại. */
export function RentalProgress({ order }: { order: AdminRentalOrder }) {
  const current = RENTAL_STAGES.indexOf(rentalStage(order));
  const cancelled = order.status === "CANCELLED";
  return (
    <ol className="flex flex-wrap items-center gap-x-1 gap-y-2 text-xs" aria-label={T.HEADING}>
      {RENTAL_STAGES.map((stage, index) => {
        const done = index < current || order.status === "COMPLETED";
        const active = index === current && !done;
        return (
          <li key={stage} className="flex items-center gap-1" aria-current={active ? "step" : undefined}>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5",
                done && "bg-brand/10 text-brand",
                active && (cancelled ? "bg-red-50 font-semibold text-red-700" : "bg-brand font-semibold text-white"),
                !done && !active && "text-surface-400",
              )}
            >
              {done ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
              {stage === "finish" && cancelled ? LABELS.rentalNextStep.STEPS.CANCELLED.title : T.STAGES[stage]}
            </span>
            {index < RENTAL_STAGES.length - 1 ? (
              <ArrowRight className="h-3 w-3 text-surface-300" aria-hidden="true" />
            ) : null}
          </li>
        );
      })}
    </ol>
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
