import { ChevronLeft, ChevronRight } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { formatDateOnly } from "@/utils/formatDate";
import type { WeekSchedule } from "../types/schedule";
import { addDays, JOB_LEGEND } from "../utils/schedule";

const T = LABELS.staff;

interface WeekNavProps {
  schedule: WeekSchedule;
  /** Một ngày trong tuần cần xem; null là tuần này. */
  onChange: (day: string | null) => void;
}

export function WeekNav({ schedule, onChange }: WeekNavProps) {
  const isThisWeek = schedule.days.includes(schedule.today);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <ButtonCommon
          variant="outline"
          size="lg"
          className="rounded-lg bg-white"
          aria-label={T.SCHEDULE_PREV_WEEK}
          onClick={() => onChange(addDays(schedule.start, -7))}
        >
          <ChevronLeft className="h-4 w-4" />
        </ButtonCommon>
        <ButtonCommon variant="outline" size="lg" className="rounded-lg bg-white text-sm" disabled={isThisWeek} onClick={() => onChange(null)}>
          {T.SCHEDULE_THIS_WEEK}
        </ButtonCommon>
        <ButtonCommon
          variant="outline"
          size="lg"
          className="rounded-lg bg-white"
          aria-label={T.SCHEDULE_NEXT_WEEK}
          onClick={() => onChange(addDays(schedule.start, 7))}
        >
          <ChevronRight className="h-4 w-4" />
        </ButtonCommon>
        <span className="ml-1 text-base font-semibold text-surface-900" aria-live="polite">
          {T.REPORT_RANGE(formatDateOnly(schedule.start), formatDateOnly(schedule.end))}
        </span>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-surface-700">
        {JOB_LEGEND.map(({ label, swatch }) => (
          <li key={label} className="flex items-center gap-1.5">
            <span className={`h-3.5 w-3.5 rounded border ${swatch}`} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
