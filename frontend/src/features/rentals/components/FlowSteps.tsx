import { LABELS } from "@/constants/labels";
import { cn } from "@/utils";
import type { FlowStep } from "../utils/flowSteps";

const T = LABELS.flow;

/** Thanh bước dọc: bước xong có dấu tích, bước hiện tại tô đậm kèm người phải làm, bước bỏ qua gạch mờ. */
export function FlowSteps({ steps, label = T.HEADING }: { steps: FlowStep[]; label?: string }) {
  let number = 0;
  return (
    <ol aria-label={label} className="space-y-0">
      {steps.map((step, index) => {
        const skipped = step.state === "skipped";
        if (!skipped) number += 1;
        const last = index === steps.length - 1;
        return (
          <li key={step.key} aria-current={step.state === "current" ? "step" : undefined} className="relative flex gap-3 pb-3 last:pb-0">
            {!last ? (
              <span
                aria-hidden="true"
                className={cn("absolute left-[11px] top-6 h-[calc(100%-1.25rem)] w-px", step.state === "done" ? "bg-brand" : "bg-surface-200")}
              />
            ) : null}
            <span
              aria-hidden="true"
              className={cn(
                "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                step.state === "done" && "bg-brand text-white",
                step.state === "current" && "bg-amber-100 text-amber-800 ring-2 ring-amber-300",
                step.state === "upcoming" && "bg-surface-100 text-surface-500",
                skipped && "bg-surface-50 text-surface-300",
              )}
            >
              {step.state === "done" ? "✓" : skipped ? "–" : number}
            </span>
            <div className="min-w-0 pt-0.5">
              <p
                className={cn(
                  "text-sm",
                  step.state === "current" ? "font-semibold text-surface-900" : "text-surface-700",
                  skipped && "text-surface-400 line-through",
                  step.state === "upcoming" && "text-surface-500",
                )}
              >
                {step.title}
                <span
                  className={cn(
                    "ml-2 rounded-full px-1.5 py-px text-[10px] font-medium no-underline",
                    step.state === "current" ? "bg-amber-100 text-amber-800" : "bg-surface-100 text-surface-500",
                  )}
                >
                  {skipped ? T.SKIPPED : T.ROLES[step.role]}
                </span>
              </p>
              {step.note ? <p className="mt-0.5 text-xs text-surface-500">{step.note}</p> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
