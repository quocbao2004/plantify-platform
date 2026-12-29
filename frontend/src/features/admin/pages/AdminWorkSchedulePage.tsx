import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingOverlay } from "@/components/common/LoadingOverlay";
import { ModalCommon } from "@/components/common/ModalCommon";
import { WeekNav } from "@/features/staff/components/WeekNav";
import type { ScheduleItem, TeamWeekSchedule } from "@/features/staff/types/schedule";
import { dayMonth, jobNote, jobTone, scheduleTypeLabel, weekdayLabel } from "@/features/staff/utils/schedule";
import { AdminPlanJobPanel } from "../components/AdminPlanJobPanel";
import { useAdminWorkSchedule, useAutoAssignWeek } from "../hooks/useAdminStaff";

const T = LABELS.admin;
const S = LABELS.staff;

/** Nhiều việc thì kéo ngay trong khung, để một người bận không đẩy cả bảng xuống. Lề âm chừa chỗ cho viền khi chọn bằng bàn phím. */
const SCROLL_AREA =
  "-m-0.5 overflow-y-auto p-0.5 [scrollbar-color:#71717a_#e4e4e7] [scrollbar-width:thin]";

/** Lịch tuần của cả đội: mỗi dòng một nhân viên, mỗi cột một ngày. */
export function AdminWorkSchedulePage() {
  const [day, setDay] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data: schedule, isLoading, isError, isFetching, refetch } = useAdminWorkSchedule(day);
  const selected = schedule?.items.find((item) => item.id === selectedId);
  const close = () => setSelectedId(null);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-brand-dark">{T.WORK_SCHEDULE_TITLE}</h1>
          <p className="mt-1 text-sm text-surface-600">{T.WORK_SCHEDULE_DESCRIPTION}</p>
        </div>
        <ButtonCommon
          variant="outline"
          size="lg"
          className="shrink-0 rounded-lg bg-white"
          aria-label={T.WORK_SCHEDULE_REFRESH}
          disabled={isFetching}
          onClick={() => refetch()}
        >
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
        </ButtonCommon>
      </div>

      {isLoading ? (
        <LoadingOverlay message={LABELS.common.LOADING_DATA} className="min-h-[240px]" />
      ) : !schedule ? (
        <EmptyState title={isError ? S.SCHEDULE_ERROR : T.WORK_SCHEDULE_NO_STAFF} />
      ) : (
        <>
          <WeekNav schedule={schedule} onChange={setDay} />
          <UnassignedJobs schedule={schedule} onSelect={setSelectedId} />
          <ScheduleTable schedule={schedule} onSelect={setSelectedId} />
        </>
      )}

      <ModalCommon
        open={selected !== undefined}
        onClose={close}
        title={selected ? scheduleTypeLabel(selected) : ""}
        className="!my-0 !ml-auto !mr-0 !h-dvh !max-h-none !max-w-[400px] !rounded-none"
      >
        {selected && schedule ? (
          <AdminPlanJobPanel key={selected.id} job={selected} schedule={schedule} onDone={close} />
        ) : null}
      </ModalCommon>
    </div>
  );
}

interface JobListProps {
  schedule: TeamWeekSchedule;
  onSelect: (id: string) => void;
}

function UnassignedJobs({ schedule, onSelect }: JobListProps) {
  const { mutate: autoAssign, isPending } = useAutoAssignWeek();
  const jobs = schedule.items.filter((item) => item.staff === null);
  if (jobs.length === 0) return null;

  return (
    <section aria-labelledby="unassigned-jobs" className="rounded-lg border border-[#e0b45c] bg-[#fffaf0] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="unassigned-jobs" className="text-base font-bold text-[#744600]">
          {T.WORK_SCHEDULE_UNASSIGNED_TITLE(jobs.length)}
        </h2>
        <ButtonCommon
          size="lg"
          className="rounded-lg text-sm"
          isLoading={isPending}
          onClick={() => autoAssign(schedule.start)}
        >
          {T.WORK_SCHEDULE_AUTO_ASSIGN}
        </ButtonCommon>
      </div>
      <ul className={`grid max-h-60 gap-3 sm:grid-cols-2 lg:grid-cols-4 ${SCROLL_AREA}`}>
        {jobs.map((item) => (
          <li key={item.id}>
            <p className="mb-1 text-xs text-surface-600">{weekdayLabel(item.date)}, {dayMonth(item.date)}</p>
            <JobChip item={item} onSelect={onSelect} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ScheduleTable({ schedule, onSelect }: JobListProps) {
  return (
    <div className="overflow-x-auto rounded-lg border border-surface-300 bg-white">
      <table className="w-full min-w-[1080px] table-fixed border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-surface-300 bg-surface-100">
            <th scope="col" className="sticky left-0 z-10 w-[16%] bg-surface-100 p-3 font-semibold text-surface-600">
              {T.WORK_SCHEDULE_COL_STAFF}
            </th>
            {schedule.days.map((date) => {
              const isToday = date === schedule.today;
              return (
                <th
                  key={date}
                  scope="col"
                  aria-current={isToday ? "date" : undefined}
                  className={`border-l border-surface-200 px-2 py-2.5 font-semibold ${isToday ? "bg-brand text-white" : "text-surface-800"}`}
                >
                  {weekdayLabel(date)}
                  <span className="block font-normal">
                    {dayMonth(date)}{isToday ? ` · ${S.SCHEDULE_TODAY}` : ""}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-200">
          {schedule.staff.map((member) => {
            const jobs = schedule.items.filter((item) => item.staff === member.id);
            return (
              <tr key={member.id}>
                <th scope="row" className="sticky left-0 z-10 bg-white p-3 align-top font-normal">
                  <span className="block text-sm font-semibold text-surface-900">{member.name}</span>
                  {member.service_areas.length > 0 ? (
                    <span className="block text-surface-600">{member.service_areas.join(", ")}</span>
                  ) : null}
                  <span className="mt-1.5 block font-semibold text-brand">{T.WORK_SCHEDULE_JOBS_IN_WEEK(jobs.length)}</span>
                  {member.is_available ? null : (
                    <span className="block font-semibold text-[#744600]">{T.WORK_SCHEDULE_UNAVAILABLE}</span>
                  )}
                </th>
                {schedule.days.map((date) => (
                  <DayCell
                    key={date}
                    jobs={jobs.filter((item) => item.date === date)}
                    max={member.max_daily_tasks}
                    isToday={date === schedule.today}
                    onSelect={onSelect}
                  />
                ))}
              </tr>
            );
          })}
          {schedule.staff.length === 0 ? (
            <tr>
              <td colSpan={schedule.days.length + 1} className="px-3 py-8 text-center text-surface-600">
                {T.WORK_SCHEDULE_NO_STAFF}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

interface DayCellProps {
  jobs: ScheduleItem[];
  max: number;
  isToday: boolean;
  onSelect: (id: string) => void;
}

function DayCell({ jobs, max, isToday, onSelect }: DayCellProps) {
  const full = jobs.length >= max;
  const overdue = jobs.filter((item) => item.overdue).length;
  return (
    <td className={`border-l border-surface-200 px-1.5 py-2.5 align-top ${isToday ? "bg-brand-sage" : ""}`}>
      {jobs.length === 0 ? (
        <span className="text-surface-500">{T.WORK_SCHEDULE_EMPTY_CELL}</span>
      ) : (
        <div className="space-y-1.5">
          <p className={full ? "font-bold text-[#744600]" : "text-surface-600"}>
            {T.WORK_SCHEDULE_LOAD(jobs.length, max)}{full ? ` · ${T.WORK_SCHEDULE_FULL}` : ""}
            {overdue > 0 ? <span className="font-bold text-red-700"> · {T.WORK_SCHEDULE_OVERDUE_COUNT(overdue)}</span> : null}
          </p>
          <div className={`max-h-80 space-y-1.5 ${SCROLL_AREA}`}>
            {jobs.map((item) => <JobChip key={item.id} item={item} onSelect={onSelect} />)}
          </div>
        </div>
      )}
    </td>
  );
}

function JobChip({ item, onSelect }: { item: ScheduleItem; onSelect: (id: string) => void }) {
  const tone = jobTone(item);
  const note = jobNote(item);
  return (
    <button
      type="button"
      onClick={() => onSelect(item.id)}
      className={`block min-h-11 w-full rounded-md border px-2 py-1.5 text-left text-xs hover:shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${tone.card} ${tone.text}`}
    >
      <span className="block font-bold">{scheduleTypeLabel(item)}</span>
      <span className="block tabular-nums">{item.time ?? S.SCHEDULE_ANY_TIME}</span>
      <span className="line-clamp-2 break-words text-surface-800" title={item.customer}>{item.customer}</span>
      {note ? <span className={`block text-[11px] font-bold ${note.className}`}>{note.label}</span> : null}
    </button>
  );
}
