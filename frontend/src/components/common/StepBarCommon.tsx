import { cn } from "@/utils/cn";

export interface StepBarItem {
  key: string;
  label: string;
}

interface StepBarCommonProps {
  steps: StepBarItem[];
  /** Vị trí chặng đang ở; bằng steps.length nghĩa là đã xong hết. */
  current: number;
  /** Quy trình bị hủy: cả thanh xám, chặng cuối màu đỏ vì không biết dừng ở chặng nào. */
  cancelledLabel?: string;
  showLabels?: boolean;
  label: string;
}

/** Thanh tiến trình ngang dùng chung cho đơn mua, đơn thuê của khách và trang quản lý. */
export function StepBarCommon({ steps, current, cancelledLabel, showLabels = true, label }: StepBarCommonProps) {
  const cancelled = cancelledLabel !== undefined;
  const activeIndex = cancelled ? steps.length - 1 : current;

  return (
    <ol
      className="grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      aria-label={label}
    >
      {steps.map((step, index) => {
        const done = !cancelled && index < current;
        const active = index === activeIndex;
        return (
          <li key={step.key} aria-current={active ? "step" : undefined} className="min-w-0">
            <span
              className={cn(
                "block h-1.5 rounded-full",
                done ? "bg-brand" : active ? (cancelled ? "bg-rose-400" : "bg-brand/50") : "bg-surface-200",
              )}
            />
            {showLabels ? (
              <span
                className={cn(
                  "mt-1.5 block break-words text-[11px] leading-tight sm:text-xs",
                  active
                    ? cn("font-semibold", cancelled ? "text-rose-700" : "text-surface-900")
                    : done ? "text-brand" : "text-surface-500",
                )}
              >
                {active && cancelled ? cancelledLabel : step.label}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
