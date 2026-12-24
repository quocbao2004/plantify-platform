import { nowDate } from "@/utils/clock";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { formatCurrencyVND, formatDateOnly, formatDateTime } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { adminDamageApi } from "../api/adminDamageApi";
import { LoadState } from "../components/contracts/LoadState";
import { FlowSteps } from "@/features/rentals/components/FlowSteps";
import { damageSteps } from "@/features/rentals/utils/flowSteps";
import type { DamageCause, DamageSeverity, DamageStatus, PlantDamageReport } from "../types/damage";
import { mediaUrl } from "@/utils/mediaUrl";

const T = LABELS.adminDamage;
const QUERY_KEY = ["admin-damage-reports"];
// Mục 4.6: phần trăm giá bán khách bồi thường khi lỗi do khách.
const COMPENSATION_PERCENT: Record<DamageSeverity, number> = { MINOR: 20, MAJOR: 50, LOST: 100 };
const STATUS_VARIANT: Record<DamageStatus, BadgeVariant> = {
  PENDING_REVIEW: "warning",
  REPLACING: "info",
  RESOLVED: "success",
};

export function AdminDamageReportsPage() {
  const [tab, setTab] = useState("PENDING_REVIEW");
  const [selected, setSelected] = useState<PlantDamageReport | null>(null);
  const reports = useQuery({ queryKey: [...QUERY_KEY, tab], queryFn: () => adminDamageApi.list(tab) });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold tracking-tight text-surface-900">{T.TITLE}</h1>
        <p className="mt-1 text-sm text-surface-500">{T.DESCRIPTION}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {T.TABS.map((item) => (
          <ButtonCommon
            key={item.value || "ALL"}
            size="sm"
            variant={tab === item.value ? "primary" : "outline"}
            onClick={() => setTab(item.value)}
          >
            {item.label}
          </ButtonCommon>
        ))}
      </div>

      {reports.isError || reports.isLoading ? (
        <LoadState isError={reports.isError} onRetry={() => void reports.refetch()} />
      ) : reports.data?.length === 0 ? (
        <p className="rounded-xl border border-surface-200 bg-white p-12 text-center text-sm text-surface-500">{T.EMPTY}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {reports.data?.map((report) => (
            <article key={report.id} className="space-y-3 rounded-xl border border-surface-200 bg-white p-4 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-surface-900">
                    {report.asset_code} · {report.plant_name} ({report.size})
                  </p>
                  <p className="font-mono text-xs text-surface-500">
                    {report.contract_code} · {report.customer_name} · {report.customer_phone}
                  </p>
                </div>
                {/* Đổi cây xong nhưng khách còn khiếu nại thì việc chưa xong: nhãn theo khiếu nại. */}
                {report.compensation_status === "DISPUTED" ? (
                  <BadgeCommon variant="warning" size="sm">
                    {report.compensation_status_display}
                  </BadgeCommon>
                ) : (
                  <BadgeCommon variant={STATUS_VARIANT[report.status]} size="sm">
                    {report.status_display}
                  </BadgeCommon>
                )}
              </div>
              <ReportSummary report={report} />
              <div className="flex justify-end">
                <ButtonCommon
                  size="sm"
                  variant={report.status === "PENDING_REVIEW" || report.compensation_status === "DISPUTED" ? "primary" : "outline"}
                  onClick={() => setSelected(report)}
                >
                  {report.status === "PENDING_REVIEW" ? T.ASSESS : T.VIEW}
                </ButtonCommon>
              </div>
            </article>
          ))}
        </div>
      )}

      <DamageReportModal report={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function ReportSummary({ report }: { report: PlantDamageReport }) {
  return (
    <div className="space-y-1 text-xs text-surface-600">
      <p>
        {T.FOUND_ON(formatDateOnly(report.created_at), report.source_task_code)}
        {report.at_return ? ` · ${T.AT_RETURN_BADGE}` : ""}
      </p>
      {report.staff_notes ? <p>{T.STAFF_NOTES(report.staff_notes)}</p> : null}
      {report.cause ? <p className="font-medium text-surface-800">{T.RESULT(report.cause_display, report.severity_display)}</p> : null}
      {report.assessment_notes ? <p>{report.assessment_notes}</p> : null}
      {report.compensation_status !== "NONE" ? (
        <p>{T.COMPENSATION(formatCurrencyVND(Number(report.compensation_amount)), report.compensation_status_display)}</p>
      ) : null}
      {report.status === "REPLACING" && report.replacement_date ? (
        <p>
          {T.REPLACING(report.replacement_asset_code, formatDateOnly(report.replacement_date), report.replacement_status_display)}
        </p>
      ) : null}
      {report.replaced_at ? <p>{T.REPLACED(report.replacement_asset_code, formatDateTime(report.replaced_at))}</p> : null}
      {report.complaint ? <p className="text-rose-700">{T.COMPLAINT(report.complaint)}</p> : null}
    </div>
  );
}

/** yyyy-mm-dd theo giờ máy; `days` ngày làm việc kể từ hôm nay (bỏ Chủ nhật). */
function workdayFromToday(days: number): string {
  const date = nowDate();
  let left = days;
  while (left > 0) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0) left -= 1;
  }
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function DamageReportModal({ report, onClose }: { report: PlantDamageReport | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [cause, setCause] = useState<DamageCause>("NATURAL");
  const [severity, setSeverity] = useState<DamageSeverity>("MAJOR");
  const [notes, setNotes] = useState("");
  const [replacement, setReplacement] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [response, setResponse] = useState("");
  const pending = report?.status === "PENDING_REVIEW";
  // Nhân viên đã đánh giá tại chỗ thì quản lý chỉ xếp cây thay; biên bản cũ hoặc lúc thu hồi thì quản lý chọn.
  const staffAssessed = Boolean(report?.cause && report?.severity);
  const finalCause = (staffAssessed ? report?.cause : cause) as DamageCause;
  const finalSeverity = (staffAssessed ? report?.severity : severity) as DamageSeverity;
  // Cây hư lúc thu hồi: hợp đồng đã kết thúc nên không đổi cây.
  // Mục 4.6: chỉ hư do tự nhiên (nặng / chết) mới đổi cây miễn phí; hư do khách thì khách bồi thường.
  const needsReplacement = finalCause === "NATURAL" && finalSeverity !== "MINOR" && !report?.at_return;
  const candidates = useQuery({
    queryKey: ["admin-damage-candidates", report?.id],
    queryFn: () => adminDamageApi.candidates(report?.id ?? ""),
    enabled: Boolean(report && pending && !report.at_return),
  });
  const done = () => {
    void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    onClose();
  };
  const assess = useMutation({
    mutationFn: adminDamageApi.assess,
    onSuccess: done,
    meta: { silentError: true, successMessage: MESSAGES.DAMAGE_ASSESSED },
  });
  const resolve = useMutation({
    mutationFn: adminDamageApi.resolveComplaint,
    onSuccess: done,
    meta: { silentError: true, successMessage: MESSAGES.DAMAGE_COMPLAINT_RESOLVED },
  });

  useEffect(() => {
    setCause("NATURAL");
    setSeverity("MAJOR");
    setNotes("");
    setReplacement("");
    // Mặc định giao cây thay vào ngày làm việc kế tiếp.
    setDeliveryDate(workdayFromToday(1));
    setResponse("");
    assess.reset();
    resolve.reset();
    // Chỉ làm mới khi mở biên bản khác.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report?.id]);

  useEffect(() => {
    if (!replacement && candidates.data?.length) setReplacement(candidates.data[0].id);
  }, [candidates.data, replacement]);

  if (!report) return null;
  const error = assess.error ?? resolve.error;
  const compensation =
    finalCause === "CUSTOMER"
      ? (Number(report.reference_price || 0) || 0) * (COMPENSATION_PERCENT[finalSeverity] / 100)
      : 0;
  const canSubmit = !needsReplacement || (replacement && deliveryDate);
  const submit = (approve: boolean) =>
    assess.mutate({
      id: report.id,
      cause: staffAssessed ? "" : cause,
      severity: staffAssessed ? "" : severity,
      notes: notes.trim(),
      approve,
      replacement_asset: approve && needsReplacement ? replacement : null,
      delivery_date: approve && needsReplacement ? deliveryDate : null,
    });

  return (
    <ModalCommon open onClose={onClose} title={T.MODAL_TITLE(report.asset_code)} className="w-full max-w-lg">
      <div className="space-y-4 pt-2 text-sm">
        {report.evidence_photo ? (
          <a href={mediaUrl(report.evidence_photo)} target="_blank" rel="noreferrer">
            <img src={mediaUrl(report.evidence_photo)} alt={report.asset_code} className="h-48 w-full rounded-lg object-cover" />
          </a>
        ) : null}
        <ReportSummary report={report} />
        <FlowSteps steps={damageSteps(report)} />

        {pending ? (
          <>
            {staffAssessed ? (
              <>
                <p className="rounded-lg border border-surface-200 bg-surface-50 p-2 text-xs text-surface-600">
                  {needsReplacement ? T.STAFF_ASSESSED : T.STAFF_ASSESSED_NO_SWAP(finalCause === "CUSTOMER")}
                </p>
                <TextareaCommon
                  id="damage-notes"
                  label={needsReplacement ? T.ADMIN_NOTES : T.NOTES}
                  rows={2}
                  maxLength={2000}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </>
            ) : (
              <>
                <SelectCommon
                  id="damage-cause"
                  label={T.CAUSE}
                  value={cause}
                  onChange={(event) => setCause(event.target.value as DamageCause)}
                  options={T.CAUSE_OPTIONS}
                />
                <SelectCommon
                  id="damage-severity"
                  label={T.SEVERITY}
                  value={severity}
                  onChange={(event) => setSeverity(event.target.value as DamageSeverity)}
                  options={T.SEVERITY_OPTIONS}
                />
                <TextareaCommon
                  id="damage-notes"
                  label={needsReplacement ? T.NOTES_OR_REASON : T.NOTES}
                  rows={2}
                  maxLength={2000}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </>
            )}
            {needsReplacement ? (
              candidates.data?.length === 0 ? (
                <p className="text-xs text-rose-600">{T.NO_CANDIDATE}</p>
              ) : (
                <>
                  <SelectCommon
                    id="damage-replacement"
                    label={T.REPLACEMENT}
                    value={replacement}
                    onChange={(event) => setReplacement(event.target.value)}
                    options={(candidates.data ?? []).map((item) => ({
                      value: item.id,
                      label: `${item.asset_code} · ${item.health}`,
                    }))}
                  />
                  <TextFieldCommon
                    id="damage-delivery-date"
                    type="date"
                    label={T.DELIVERY_DATE}
                    min={workdayFromToday(0)}
                    max={workdayFromToday(3)}
                    value={deliveryDate}
                    onChange={(event) => setDeliveryDate(event.target.value)}
                  />
                </>
              )
            ) : (
              <p className="text-xs text-surface-600">
                {report.at_return ? T.AT_RETURN_NOTE : finalCause === "CUSTOMER" ? T.CUSTOMER_NO_SWAP_NOTE : T.MINOR_NOTE}
              </p>
            )}
            {finalCause === "CUSTOMER" ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
                {T.COMPENSATION_PREVIEW(formatCurrencyVND(compensation), COMPENSATION_PERCENT[finalSeverity])}
              </p>
            ) : null}
          </>
        ) : report.compensation_status === "DISPUTED" ? (
          <TextareaCommon
            id="damage-response"
            label={T.COMPLAINT_RESPONSE}
            rows={2}
            maxLength={1000}
            value={response}
            onChange={(event) => setResponse(event.target.value)}
          />
        ) : null}

        {error ? (
          <p role="alert" className="text-rose-600">
            {getApiErrorMessage(error)}
          </p>
        ) : null}

        {pending && needsReplacement && (!notes.trim() || !canSubmit) ? (
          <p className="text-right text-xs text-surface-500">
            {[!canSubmit ? T.APPROVE_NEEDS : "", !notes.trim() ? T.REJECT_NEEDS_REASON : ""].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2 border-t border-surface-200 pt-3">
          <ButtonCommon size="sm" variant="outline" onClick={onClose}>
            {LABELS.common.CLOSE}
          </ButtonCommon>
          {pending && needsReplacement ? (
            <>
              {/* Không duyệt: không đổi cây, chỉ tính bồi thường nếu do khách. Cần ghi lý do. */}
              <ButtonCommon
                size="sm"
                variant="outline"
                disabled={!notes.trim()}
                title={notes.trim() ? undefined : T.REJECT_NEEDS_REASON}
                isLoading={assess.isPending && assess.variables?.approve === false}
                onClick={() => submit(false)}
              >
                {T.REJECT}
              </ButtonCommon>
              <ButtonCommon
                size="sm"
                disabled={!canSubmit}
                isLoading={assess.isPending && assess.variables?.approve !== false}
                onClick={() => submit(true)}
              >
                {T.APPROVE}
              </ButtonCommon>
            </>
          ) : pending ? (
            <ButtonCommon size="sm" isLoading={assess.isPending} onClick={() => submit(true)}>
              {T.SUBMIT}
            </ButtonCommon>
          ) : null}
          {report.compensation_status === "DISPUTED" ? (
            <>
              <ButtonCommon
                size="sm"
                variant="outline"
                isLoading={resolve.isPending}
                onClick={() => resolve.mutate({ id: report.id, waive: false, response: response.trim() })}
              >
                {T.KEEP}
              </ButtonCommon>
              <ButtonCommon
                size="sm"
                isLoading={resolve.isPending}
                onClick={() => resolve.mutate({ id: report.id, waive: true, response: response.trim() })}
              >
                {T.WAIVE}
              </ButtonCommon>
            </>
          ) : null}
        </div>
      </div>
    </ModalCommon>
  );
}
