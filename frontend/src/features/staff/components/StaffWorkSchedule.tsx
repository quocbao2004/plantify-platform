import { useState } from "react";
import { LABELS } from "@/constants/labels";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingOverlay } from "@/components/common/LoadingOverlay";
import { useStaffMySchedule } from "../hooks/useStaffTasks";
import type { ScheduleItem, WeekSchedule } from "../types/schedule";
import { dayMonth, jobNote, jobTone, scheduleTypeLabel, weekdayLabel } from "../utils/schedule";
import { WeekNav } from "./WeekNav";

const T = LABELS.staff;

const NOON = "12:00";
const DAY_PARTS: { label: string; hint: string; includes: (time: string | null) => boolean }[] = [
  { label: T.SCHEDULE_MORNING, hint: T.SCHEDULE_MORNING_HOURS, includes: (time) => time !== null && time < NOON },
  { label: T.SCHEDULE_AFTERNOON, hint: T.SCHEDULE_AFTERNOON_HOURS, includes: (time) => time !== null && time >= NOON },
  { label: T.SCHEDULE_ANY_TIME, hint: T.SCHEDULE_ANY_TIME_HINT, includes: (time) => time === null },
];

/** Lịch tuần của nhân viên đang đăng nhập: bảng theo buổi trên máy tính, chọn từng ngày trên điện thoại. */
export function StaffWorkSchedule() {
  const [day, setDay] = useState<string | null>(null);
  const { data: schedule, isLoading, isError } = useStaffMySchedule(day);

  if (isLoading) return <LoadingOverlay message={LABELS.common.LOADING_DATA} className="min-h-[200px]" />;
  if (!schedule) return <EmptyState title={isError ? T.SCHEDULE_ERROR : T.SCHEDULE_EMPTY_WEEK} />;

  const overdue = schedule.items.filter((item) => item.overdue).length;
  return (
    <section className="space-y-5" aria-labelledby="my-schedule">
      <div>
        <h2 id="my-schedule" className="font-serif text-2xl font-bold text-brand-dark">{T.SCHEDULE_TITLE}</h2>
        <p className="mt-1 text-base text-surface-700">
          {schedule.days.includes(schedule.today)
            ? T.SCHEDULE_TODAY_JOBS(schedule.items.filter((item) => item.date === schedule.today).length)
            : null}{" "}
          {overdue > 0 ? <strong className="text-red-700">{T.SCHEDULE_OVERDUE_JOBS(overdue)}</strong> : null}
        </p>
      </div>
      <WeekNav schedule={schedule} onChange={setDay} />
      <WeekTable schedule={schedule} />
      <DayAgenda schedule={schedule} />
    </section>
  );
}

function WeekTable({ schedule }: { schedule: WeekSchedule }) {
  return (
    <div className="hidden overflow-x-auto rounded-lg border border-surface-300 bg-white md:block">
      <table className="w-full min-w-[700px] table-fixed border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-surface-300 bg-surface-100">
            <th scope="col" className="w-[16%] p-3 font-semibold">{T.SCHEDULE_COL_DAY}</th>
            {DAY_PARTS.map(({ label, hint }) => (
              <th key={label} scope="col" className="border-l border-surface-200 p-3 font-semibold">
                {label} <span className="font-normal text-surface-600">{hint}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-200">
          {schedule.days.map((date) => {
            const jobs = schedule.items.filter((item) => item.date === date);
            const isToday = date === schedule.today;
            return (
              <tr key={date} className={isToday ? "bg-brand-sage" : undefined}>
                <th
                  scope="row"
                  aria-current={isToday ? "date" : undefined}
                  className={`px-3 py-3.5 align-top font-normal ${isToday ? "bg-brand text-white" : "text-surface-900"}`}
                >
                  <span className="block text-[15px] font-bold">{weekdayLabel(date)}</span>
                  <span className="block">{dayMonth(date)}{isToday ? ` · ${T.SCHEDULE_TODAY}` : ""}</span>
                  <span className="mt-1 block">{jobs.length ? T.SCHEDULE_DAY_JOBS(jobs.length) : T.SCHEDULE_NO_JOBS}</span>
                </th>
                {DAY_PARTS.map(({ label, includes }) => (
                  <td key={label} className="border-l border-surface-200 p-2.5 align-top">
                    <div className="space-y-2">
                      {jobs.filter((item) => includes(item.time)).map((item) => <JobCard key={item.id} item={item} />)}
                    </div>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DayAgenda({ schedule }: { schedule: WeekSchedule }) {
  const [picked, setPicked] = useState(schedule.today);
  // Sang tuần khác thì mở ngày đầu tiên có việc.
  const day = schedule.days.includes(picked) ? picked : (schedule.items[0]?.date ?? schedule.start);
  const jobs = schedule.items.filter((item) => item.date === day);

  return (
    <div className="space-y-3 md:hidden">
      <div className="grid grid-cols-7 gap-1">
        {schedule.days.map((date) => {
          const count = schedule.items.filter((item) => item.date === date).length;
          return (
            <button
              key={date}
              type="button"
              aria-pressed={date === day}
              aria-label={`${weekdayLabel(date)} ${dayMonth(date)}, ${count ? T.SCHEDULE_DAY_JOBS(count) : T.SCHEDULE_NO_JOBS}`}
              onClick={() => setPicked(date)}
              className={`flex h-[76px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${date === day ? "border-brand bg-brand text-white" : "border-surface-300 bg-white text-surface-800"}`}
            >
              <span className="text-xs">{T.WEEKDAYS_SHORT[new Date(`${date}T00:00:00Z`).getUTCDay()]}</span>
              <span className="text-lg font-bold leading-tight">{date.slice(8)}</span>
              <span className="whitespace-nowrap text-[11px]">{count ? T.SCHEDULE_DAY_JOBS(count) : "–"}</span>
            </button>
          );
        })}
      </div>
      <h3 className="pt-1 text-base font-bold text-surface-900">
        {weekdayLabel(day)}, {dayMonth(day)}{day === schedule.today ? ` · ${T.SCHEDULE_TODAY}` : ""}
      </h3>
      {jobs.length === 0 ? (
        <p className="rounded-lg border border-surface-200 bg-white px-4 py-6 text-sm text-surface-600">{T.SCHEDULE_NO_JOBS}</p>
      ) : (
        jobs.map((item) => <JobCard key={item.id} item={item} />)
      )}
    </div>
  );
}

function JobCard({ item }: { item: ScheduleItem }) {
  const tone = jobTone(item);
  const note = jobNote(item);
  return (
    <article className={`rounded-lg border p-3 text-sm ${tone.card}`}>
      <div className={`flex flex-wrap justify-between gap-x-3 gap-y-0.5 ${tone.text}`}>
        <strong>{item.time ?? T.SCHEDULE_ANY_TIME} · {scheduleTypeLabel(item)}</strong>
        {note ? <span className={`text-[13px] font-bold ${note.className}`}>{note.label}</span> : null}
      </div>
      <p className="mt-0.5 font-semibold text-surface-900">{item.customer}</p>
      <p className="text-surface-700">{item.address}</p>
      <p className="text-xs text-surface-600">{item.code} · {item.reference}</p>
      <a href={`tel:${item.phone}`} className="inline-flex min-h-11 items-center font-semibold text-brand underline md:min-h-8">
        {T.SCHEDULE_CALL(item.phone)}
      </a>
    </article>
  );
}
