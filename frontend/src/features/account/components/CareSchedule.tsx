import { useQuery } from "@tanstack/react-query";
import { CalendarCheck2 } from "lucide-react";
import { BadgeCommon } from "@/components/common";
import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { LABELS } from "@/constants/labels";
import type { AdminMaintenanceTask } from "@/features/admin/types";
import { rentalsApi } from "@/features/rentals/api/rentalsApi";
import { cn, formatDateOnly, formatDateTime } from "@/utils";
import { nowDate } from "@/utils/clock";

const T = LABELS.account.CARE;

type VisitState = "DONE" | "TODAY" | "IN_PROGRESS" | "UPCOMING" | "MISSED";

const VARIANT: Record<VisitState, BadgeVariant> = {
  DONE: "success",
  TODAY: "warning",
  IN_PROGRESS: "info",
  UPCOMING: "neutral",
  MISSED: "error",
};

const dayKey = (value: Date) =>
  `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;

function visitState(task: AdminMaintenanceTask, today: string): VisitState {
  if (task.status === "COMPLETED") return "DONE";
  if (task.status === "IN_PROGRESS") return "IN_PROGRESS";
  const day = dayKey(new Date(task.scheduled_date));
  if (day === today) return "TODAY";
  return day < today ? "MISSED" : "UPCOMING";
}

/** Mọi lượt chăm sóc định kỳ của hợp đồng theo thứ tự tháng: khách thấy đã chăm mấy lượt, lượt tới vào ngày nào, ai đến. */
export function CareSchedule({ contractId }: { contractId: string }) {
  // Cùng khóa với CarePanel nên chỉ gọi API một lần.
  const care = useQuery({
    queryKey: ["user-rental-care", contractId],
    queryFn: () => rentalsApi.care(contractId),
  });
  if (!care.data) return null;

  const visits = care.data
    .filter((task) => task.task_type === "PERIODIC_CARE")
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  const today = dayKey(nowDate());
  const done = visits.filter((task) => task.status === "COMPLETED").length;

  return (
    <section aria-label={T.TITLE} className="space-y-3" data-testid="care-schedule">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-surface-900">
            <CalendarCheck2 className="h-4 w-4 text-brand" aria-hidden="true" />
            {T.TITLE}
          </h2>
          <p className="mt-0.5 max-w-2xl text-xs text-surface-500">{T.HINT}</p>
        </div>
        {visits.length ? <p className="text-sm font-medium text-brand">{T.PROGRESS(done, visits.length)}</p> : null}
      </div>
      {visits.length === 0 ? (
        <p className="text-sm text-surface-500">{T.EMPTY}</p>
      ) : (
        <ol className="space-y-2">
          {visits.map((task, index) => {
            const state = visitState(task, today);
            return (
              <li
                key={task.id}
                className={cn(
                  "flex flex-wrap items-center gap-3 rounded-xl border bg-white p-3",
                  state === "TODAY" || state === "IN_PROGRESS" ? "border-amber-200 bg-amber-50/50" : "border-surface-200/80",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    state === "DONE" ? "bg-brand text-white" : "bg-surface-100 text-surface-600",
                  )}
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-surface-900">{formatDateOnly(task.scheduled_date)}</p>
                  <p className="text-xs text-surface-500">
                    {state === "DONE" && task.completed_date
                      ? T.DONE_AT(formatDateTime(task.completed_date))
                      : task.staff_name
                        ? T.STAFF(task.staff_name)
                        : T.STAFF_PENDING}
                    {state === "DONE" && task.items?.length ? ` · ${T.CHECKED(task.items.length)}` : ""}
                  </p>
                </div>
                <BadgeCommon variant={VARIANT[state]} size="sm" dot>
                  {T.STATUS[state]}
                </BadgeCommon>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
