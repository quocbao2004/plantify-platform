import { nowMs } from "@/utils/clock";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ButtonCommon, TextareaCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import type { PlantDamageReport } from "@/features/admin/types";
import { formatCurrencyVND, formatDateOnly, formatDateTime } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { rentalsApi } from "../api/rentalsApi";

const T = LABELS.rentals;

/** Cây hư hại trong kỳ thuê: kết luận của cửa hàng, lịch đổi cây và khoản bồi thường khách có thể khiếu nại. */
export function DamageNotices({ contractId }: { contractId: string }) {
  const reports = useQuery({
    queryKey: ["user-rental-damage", contractId],
    queryFn: () => rentalsApi.damageReports(contractId),
  });
  if (!reports.data?.length) return null;
  return (
    <div className="space-y-2">
      {reports.data.map((report) => (
        <DamageNotice key={report.id} report={report} contractId={contractId} />
      ))}
    </div>
  );
}

function DamageNotice({ report, contractId }: { report: PlantDamageReport; contractId: string }) {
  const queryClient = useQueryClient();
  const [complaining, setComplaining] = useState(false);
  const [text, setText] = useState("");
  const complain = useMutation({
    mutationFn: rentalsApi.complainDamage,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["user-rental-damage", contractId] }),
    meta: { silentError: true, successMessage: MESSAGES.RENTAL_DAMAGE_COMPLAINED },
  });
  const canComplain =
    report.compensation_status === "PENDING" &&
    Boolean(report.complaint_deadline) &&
    new Date(report.complaint_deadline ?? 0).getTime() > nowMs();

  return (
    <article className="space-y-1.5 rounded-lg border border-rose-200 bg-rose-50/60 p-3 text-xs text-rose-900">
      <p className="font-semibold">{T.DAMAGE_TITLE(report.asset_code, report.plant_name)}</p>
      {report.status === "PENDING_REVIEW" ? <p>{T.DAMAGE_REVIEWING}</p> : null}
      {report.cause ? <p>{T.DAMAGE_RESULT(report.cause_display, report.severity_display)}</p> : null}
      {report.assessment_notes ? <p>{T.DAMAGE_REASON(report.assessment_notes)}</p> : null}
      {report.status === "REPLACING" && report.replacement_date ? (
        <p>{T.DAMAGE_REPLACING(report.replacement_asset_code, formatDateOnly(report.replacement_date))}</p>
      ) : null}
      {report.replaced_at ? <p>{T.DAMAGE_REPLACED(report.replacement_asset_code)}</p> : null}
      {report.compensation_status !== "NONE" ? (
        <p className="font-medium">
          {T.DAMAGE_BILL(formatCurrencyVND(Number(report.compensation_amount)))} ({report.compensation_status_display})
        </p>
      ) : null}
      {report.complaint ? <p>{T.DAMAGE_COMPLAINED(report.complaint)}</p> : null}
      {report.complaint_response ? <p>{T.DAMAGE_RESPONSE(report.complaint_response)}</p> : null}

      {canComplain ? (
        complaining ? (
          <div className="space-y-2 pt-1">
            <TextareaCommon
              label={T.DAMAGE_COMPLAIN_LABEL}
              helperText={T.DAMAGE_COMPLAIN_HELP}
              autoFocus
              maxLength={1000}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            {complain.error ? (
              <p role="alert" className="text-rose-600">
                {getApiErrorMessage(complain.error)}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <ButtonCommon size="sm" variant="outline" disabled={complain.isPending} onClick={() => setComplaining(false)}>
                {LABELS.contracts.BACK}
              </ButtonCommon>
              <ButtonCommon
                size="sm"
                disabled={!text.trim()}
                isLoading={complain.isPending}
                onClick={() => complain.mutate({ id: report.id, text: text.trim() })}
              >
                {T.DAMAGE_COMPLAIN_SEND}
              </ButtonCommon>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 pt-1">
            <span>{T.DAMAGE_COMPLAIN_UNTIL(formatDateTime(report.complaint_deadline ?? ""))}</span>
            <ButtonCommon size="sm" variant="outline" onClick={() => setComplaining(true)}>
              {T.DAMAGE_COMPLAIN}
            </ButtonCommon>
          </div>
        )
      ) : null}
    </article>
  );
}
