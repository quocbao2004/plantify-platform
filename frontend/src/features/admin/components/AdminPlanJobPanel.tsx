import { useState } from "react";
import { Link } from "react-router-dom";
import { LABELS } from "@/constants/labels";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import type { PlanJobPayload, ScheduleItem, TeamWeekSchedule } from "@/features/staff/types/schedule";
import { dayMonth, scheduleStatus, weekdayLabel } from "@/features/staff/utils/schedule";
import { usePlanJob } from "../hooks/useAdminStaff";

const T = LABELS.admin;
const S = LABELS.staff;

interface AdminPlanJobPanelProps {
  job: ScheduleItem;
  schedule: TeamWeekSchedule;
  onDone: () => void;
}

/** Chi tiết một việc trên lịch; việc chưa bắt đầu thì chọn được người làm và ngày giờ. */
export function AdminPlanJobPanel({ job, schedule, onDone }: AdminPlanJobPanelProps) {
  const status = scheduleStatus(job);
  const rows: [string, React.ReactNode][] = [
    [S.REPORT_COL_CODE, job.code],
    [S.REPORT_COL_REF, job.reference],
    [S.SCHEDULE_COL_CUSTOMER, job.customer],
    [T.WORK_SCHEDULE_PHONE, <a key="phone" href={`tel:${job.phone}`} className="text-brand hover:underline">{job.phone}</a>],
    [T.WORK_SCHEDULE_ADDRESS, job.address],
    [
      T.WORK_SCHEDULE_CURRENT_STAFF,
      schedule.staff.find((member) => member.id === job.staff)?.name ?? T.WORK_SCHEDULE_UNASSIGNED,
    ],
    [
      S.SCHEDULE_COL_STATUS,
      <span key="status" className="flex flex-wrap items-center gap-2">
        <BadgeCommon variant={status.variant} size="sm" dot dotColor={status.dotColor}>{status.label}</BadgeCommon>
        {job.overdue ? <span className="font-semibold text-red-700">{S.SCHEDULE_OVERDUE}</span> : null}
      </span>,
    ],
  ];

  return (
    <div className="space-y-5 text-sm">
      <p className="text-surface-600">
        {job.time ?? S.SCHEDULE_ANY_TIME}, {weekdayLabel(job.date)} {dayMonth(job.date)}
      </p>
      <dl className="space-y-2">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[6rem_1fr] gap-3">
            <dt className="text-surface-600">{label}</dt>
            <dd className="min-w-0 break-words text-surface-900">{value}</dd>
          </div>
        ))}
      </dl>
      {job.editable ? (
        <PlanForm job={job} schedule={schedule} onDone={onDone} />
      ) : (
        <p className="rounded-lg bg-surface-100 p-3 text-surface-700">{T.WORK_SCHEDULE_LOCKED}</p>
      )}
      <Link
        to={job.kind === "CARE" ? "/admin/maintenance" : "/admin/shipping"}
        className="inline-block font-semibold text-brand hover:underline"
      >
        {job.kind === "CARE" ? T.WORK_SCHEDULE_OPEN_CARE : T.WORK_SCHEDULE_OPEN_SHIPPING}
      </Link>
    </div>
  );
}

function PlanForm({ job, schedule, onDone }: AdminPlanJobPanelProps) {
  const [staff, setStaff] = useState(job.staff);
  const [date, setDate] = useState(job.date);
  const [time, setTime] = useState(job.time ?? "");
  const { mutate: plan, isPending } = usePlanJob();

  const payload: PlanJobPayload = {};
  if (staff && staff !== job.staff) payload.staff = staff;
  if (date && date !== job.date) payload.date = date;
  if (time && time !== job.time) payload.time = time;

  // Ngày ngoài tuần đang xem thì không có số liệu để đếm.
  const dayIsLoaded = schedule.days.includes(date);
  const jobsOf = (member: string) =>
    schedule.items.filter((item) => item.staff === member && item.date === date && item.id !== job.id).length;

  return (
    <FormCommon
      id="plan-job-form"
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        plan({ job, payload }, { onSuccess: onDone });
      }}
    >
      <fieldset className="space-y-2">
        <legend className="mb-2 font-semibold text-surface-900">{T.WORK_SCHEDULE_PICK_STAFF}</legend>
        {schedule.staff.map((member) => {
          const count = jobsOf(member.id);
          const notes = member.is_available
            ? [
                dayIsLoaded ? T.WORK_SCHEDULE_LOAD_THAT_DAY(count, member.max_daily_tasks) : null,
                dayIsLoaded && count >= member.max_daily_tasks ? T.WORK_SCHEDULE_FULL : null,
                job.area_staff?.includes(member.id) ? T.WORK_SCHEDULE_AREA_MATCH : null,
              ]
            : [T.WORK_SCHEDULE_UNAVAILABLE];
          return (
            <label
              key={member.id}
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-surface-300 px-3 py-2 has-[:checked]:border-brand has-[:checked]:bg-brand-sage has-[:disabled]:cursor-not-allowed has-[:disabled]:bg-surface-50"
            >
              <input
                type="radio"
                name="plan-job-staff"
                value={member.id}
                checked={staff === member.id}
                disabled={!member.is_available}
                onChange={() => setStaff(member.id)}
                className="h-[18px] w-[18px] shrink-0 accent-brand"
              />
              <span className="min-w-0">
                <span className="block font-semibold text-surface-900">{member.name}</span>
                <span className="block text-[13px] text-surface-600">{notes.filter(Boolean).join(" · ")}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <TextFieldCommon
          id="plan-job-date"
          type="date"
          required
          label={T.WORK_SCHEDULE_DATE}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="h-11"
        />
        {/* Đơn mua chỉ hẹn theo ngày. */}
        {job.type === "PURCHASE" ? null : (
          <TextFieldCommon
            id="plan-job-time"
            type="time"
            min="08:00"
            max="17:30"
            required={job.time !== null}
            label={T.WORK_SCHEDULE_TIME}
            value={time}
            onChange={(event) => setTime(event.target.value)}
            className="h-11"
          />
        )}
      </div>
      <ButtonCommon
        type="submit"
        size="lg"
        className="w-full rounded-lg text-sm"
        isLoading={isPending}
        disabled={Object.keys(payload).length === 0}
      >
        {T.WORK_SCHEDULE_SAVE}
      </ButtonCommon>
    </FormCommon>
  );
}
