import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Leaf } from "lucide-react";
import { BadgeCommon, ButtonCommon, TextareaCommon } from "@/components/common";
import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { MAINTENANCE_HEALTH_CONFIG, MAINTENANCE_TYPE_LABELS } from "@/features/admin/constants/maintenance";
import type { AdminMaintenanceTask, CareCustomerStatus } from "@/features/admin/types";
import { formatDateOnly, formatDateTime } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { rentalsApi } from "../api/rentalsApi";
import { DamageNotices } from "./DamageNotices";
import { mediaUrl } from "@/utils/mediaUrl";

const T = LABELS.rentals;
const MAX_TEXT_LENGTH = 1000;
const REPORTS_SHOWN = 3;

const CUSTOMER_STATUS_VARIANT: Record<CareCustomerStatus, BadgeVariant> = {
  PENDING: "warning",
  CONFIRMED: "success",
  AUTO_CONFIRMED: "success",
  DISPUTED: "error",
};

const isOpen = (task: AdminMaintenanceTask) => task.status === "SCHEDULED" || task.status === "IN_PROGRESS";

/** Lịch chăm sóc trong kỳ thuê: lượt sắp tới, phiếu từng lượt để khách xác nhận, và báo cây yếu. */
export function CarePanel({ contractId }: { contractId: string }) {
  const queryClient = useQueryClient();
  const [reporting, setReporting] = useState(false);
  const [description, setDescription] = useState("");
  const [showAll, setShowAll] = useState(false);
  const queryKey = ["user-rental-care", contractId];
  const care = useQuery({ queryKey, queryFn: () => rentalsApi.care(contractId) });
  const refresh = () => void queryClient.invalidateQueries({ queryKey });
  const report = useMutation({
    mutationFn: rentalsApi.reportIssue,
    onSuccess: () => {
      setReporting(false);
      setDescription("");
      refresh();
    },
    meta: { silentError: true, successMessage: MESSAGES.RENTAL_ISSUE_REPORTED },
  });

  const tasks = care.data ?? [];
  const next = tasks.filter(isOpen).sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))[0];
  const reports = tasks.filter((task) => task.status === "COMPLETED");
  const shown = showAll ? reports : reports.slice(0, REPORTS_SHOWN);

  return (
    <section aria-label={T.CARE_PANEL_TITLE} className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
          <Leaf className="h-4 w-4" aria-hidden="true" />
          {T.CARE_PANEL_TITLE}
        </p>
        {!reporting && (
          <ButtonCommon size="sm" variant="outline" onClick={() => setReporting(true)}>
            {T.CARE_REPORT_ISSUE}
          </ButtonCommon>
        )}
      </div>

      {reporting && (
        <div className="space-y-2 rounded-lg border border-surface-200 bg-white p-3">
          <TextareaCommon
            label={T.CARE_ISSUE_LABEL}
            helperText={T.CARE_ISSUE_HELP}
            autoFocus
            maxLength={MAX_TEXT_LENGTH}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          {report.error ? (
            <p role="alert" className="text-xs text-rose-600">
              {getApiErrorMessage(report.error)}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <ButtonCommon size="sm" variant="outline" disabled={report.isPending} onClick={() => setReporting(false)}>
              {LABELS.contracts.BACK}
            </ButtonCommon>
            <ButtonCommon
              size="sm"
              disabled={description.trim().length < 5}
              isLoading={report.isPending}
              onClick={() => report.mutate({ contractId, description: description.trim() })}
            >
              {T.CARE_ISSUE_SEND}
            </ButtonCommon>
          </div>
        </div>
      )}

      {care.isError ? <p className="text-xs text-rose-600">{T.CARE_LOAD_ERROR}</p> : null}

      <DamageNotices contractId={contractId} />

      {next ? (
        <div className="text-xs text-emerald-900">
          <p className="font-medium">
            {T.CARE_NEXT(formatDateTime(next.scheduled_date), MAINTENANCE_TYPE_LABELS[next.task_type])}
          </p>
          {next.staff_name ? <p>{T.CARE_STAFF(next.staff_name, next.staff_phone)}</p> : null}
        </div>
      ) : null}

      {care.isSuccess && reports.length === 0 ? <p className="text-xs text-surface-500">{T.CARE_NO_REPORT}</p> : null}

      {shown.map((task) => (
        <CareReport key={task.id} task={task} onChanged={refresh} />
      ))}

      {!showAll && reports.length > REPORTS_SHOWN ? (
        <ButtonCommon size="sm" variant="ghost" onClick={() => setShowAll(true)}>
          {T.CARE_SHOW_MORE(reports.length - REPORTS_SHOWN)}
        </ButtonCommon>
      ) : null}
    </section>
  );
}

function CareReport({ task, onChanged }: { task: AdminMaintenanceTask; onChanged: () => void }) {
  const [disputing, setDisputing] = useState(false);
  const [feedback, setFeedback] = useState("");
  const confirm = useMutation({
    mutationFn: rentalsApi.confirmCare,
    onSuccess: onChanged,
    meta: { silentError: true, successMessage: MESSAGES.RENTAL_CARE_CONFIRMED },
  });
  const dispute = useMutation({
    mutationFn: rentalsApi.disputeCare,
    onSuccess: onChanged,
    meta: { silentError: true, successMessage: MESSAGES.RENTAL_CARE_DISPUTED },
  });
  const health = MAINTENANCE_HEALTH_CONFIG[task.health_status];
  const waiting = task.customer_status === "PENDING";
  const error = confirm.error ?? dispute.error;

  return (
    <article className="space-y-2 rounded-lg border border-surface-200 bg-white p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-surface-900">
          {T.CARE_REPORT_TITLE(
            formatDateOnly(task.completed_date ?? task.scheduled_date),
            MAINTENANCE_TYPE_LABELS[task.task_type],
          )}
        </p>
        <div className="flex gap-1.5">
          <BadgeCommon variant={health.variant} size="sm">
            {health.label}
          </BadgeCommon>
          {task.customer_status ? (
            <BadgeCommon variant={CUSTOMER_STATUS_VARIANT[task.customer_status]} size="sm">
              {task.customer_status_display}
            </BadgeCommon>
          ) : null}
        </div>
      </div>
      {task.staff_name ? <p className="text-surface-500">{T.CARE_STAFF(task.staff_name)}</p> : null}

      <ul className="grid gap-2 sm:grid-cols-2">
        {task.items.map((item) => (
          <li key={item.id} className="overflow-hidden rounded-lg border border-surface-200">
            <a href={mediaUrl(item.photo)} target="_blank" rel="noreferrer">
              <img src={mediaUrl(item.photo)} alt={T.CARE_PHOTO_ALT(item.asset_code)} className="h-32 w-full object-cover" />
            </a>
            <div className="space-y-0.5 p-2">
              <p className="font-medium text-surface-900">
                {item.asset_code} · {MAINTENANCE_HEALTH_CONFIG[item.health_status].label}
              </p>
              {item.notes ? <p className="text-surface-600">{item.notes}</p> : null}
            </div>
          </li>
        ))}
      </ul>
      {task.notes ? <p className="text-surface-600">{task.notes}</p> : null}
      {task.customer_feedback ? <p className="text-rose-700">{T.CARE_FEEDBACK(task.customer_feedback)}</p> : null}

      {waiting ? (
        <div className="space-y-2 border-t border-surface-100 pt-2">
          {task.confirm_deadline ? (
            <p className="text-amber-800">{T.CARE_WAITING(formatDateTime(task.confirm_deadline))}</p>
          ) : null}
          {disputing ? (
            <TextareaCommon
              label={T.CARE_DISPUTE_LABEL}
              helperText={T.CARE_DISPUTE_HELP}
              autoFocus
              maxLength={MAX_TEXT_LENGTH}
              value={feedback}
              onChange={(event) => setFeedback(event.target.value)}
            />
          ) : null}
          {error ? (
            <p role="alert" className="text-rose-600">
              {getApiErrorMessage(error)}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            {disputing ? (
              <>
                <ButtonCommon size="sm" variant="outline" disabled={dispute.isPending} onClick={() => setDisputing(false)}>
                  {LABELS.contracts.BACK}
                </ButtonCommon>
                <ButtonCommon
                  size="sm"
                  variant="danger"
                  disabled={!feedback.trim()}
                  isLoading={dispute.isPending}
                  onClick={() => dispute.mutate({ id: task.id, feedback: feedback.trim() })}
                >
                  {T.CARE_DISPUTE_SEND}
                </ButtonCommon>
              </>
            ) : (
              <>
                <ButtonCommon
                  size="sm"
                  variant="outline"
                  className="border-rose-200 text-rose-600 hover:bg-rose-50"
                  disabled={confirm.isPending}
                  onClick={() => setDisputing(true)}
                >
                  {T.CARE_DISPUTE}
                </ButtonCommon>
                <ButtonCommon size="sm" isLoading={confirm.isPending} onClick={() => confirm.mutate(task.id)}>
                  {T.CARE_CONFIRM}
                </ButtonCommon>
              </>
            )}
          </div>
        </div>
      ) : null}
    </article>
  );
}
