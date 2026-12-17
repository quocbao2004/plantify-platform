import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ButtonCommon, SelectCommon, TextareaCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import type { RentalExtension } from "@/features/admin/types";
import { formatCurrencyVND, formatDateOnly } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { rentalsApi } from "../api/rentalsApi";

const T = LABELS.rentals;
const OPEN = ["PENDING", "APPROVED"];

/** Cuối kỳ thuê (BR-20, BR-21): khách gửi gia hạn, cửa hàng duyệt, khách trả kỳ mới qua VNPay. */
export function ExtensionPanel({ contractId }: { contractId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["rental-extensions", contractId];
  const extensions = useQuery({
    queryKey,
    queryFn: () => rentalsApi.extensions(contractId),
    meta: { silentError: true },
  });
  const [months, setMonths] = useState("");
  const [note, setNote] = useState("");

  const send = useMutation({
    mutationFn: rentalsApi.requestExtension,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey }),
    meta: { successMessage: MESSAGES.RENTAL_EXTENSION_SENT },
  });
  const pay = useMutation({
    mutationFn: rentalsApi.payExtension,
    onSuccess: (url) => window.location.assign(url),
    meta: { silentError: true },
  });

  const data = extensions.data;
  if (!data) return null;
  const latest: RentalExtension | undefined = data.data[0];
  const open = latest && OPEN.includes(latest.status) ? latest : undefined;
  // So theo ngày giờ máy khách (giờ Việt Nam), không theo UTC.
  const today = new Date().toLocaleDateString("sv-SE");
  const canAsk = !open && today <= data.request_deadline;
  const chosen = months || String(data.options[0]?.months ?? "");

  return (
    <section aria-label={T.EXTEND_TITLE} className="space-y-3 rounded-xl border border-surface-200 bg-white p-4 text-sm">
      <h3 className="font-semibold text-surface-900">{T.EXTEND_TITLE}</h3>
      <p className="text-surface-600">
        {canAsk || open
          ? T.EXTEND_ENDS(formatDateOnly(data.end_date), formatDateOnly(data.request_deadline))
          : T.EXTEND_CLOSED(formatDateOnly(data.end_date))}
      </p>

      {latest ? <ExtensionStatusLine extension={latest} /> : null}

      {open?.status === "APPROVED" ? (
        <div className="space-y-2">
          <ButtonCommon size="sm" isLoading={pay.isPending} onClick={() => pay.mutate(contractId)}>
            {T.EXTEND_PAY}
          </ButtonCommon>
          {pay.isError ? (
            <p role="alert" className="text-xs text-rose-600">
              {getApiErrorMessage(pay.error)}
            </p>
          ) : null}
        </div>
      ) : null}

      {canAsk ? (
        <div className="space-y-3">
          <SelectCommon
            label={T.EXTEND_MONTHS}
            value={chosen}
            onChange={(event) => setMonths(event.target.value)}
            options={data.options.map((option) => ({
              value: String(option.months),
              label: T.EXTEND_OPTION(option.months, formatCurrencyVND(Number(option.amount))),
            }))}
          />
          <TextareaCommon label={T.EXTEND_NOTE} value={note} onChange={(event) => setNote(event.target.value)} rows={2} />
          <ButtonCommon
            size="sm"
            isLoading={send.isPending}
            onClick={() => send.mutate({ contractId, months: Number(chosen), note: note.trim() })}
          >
            {T.EXTEND_SEND}
          </ButtonCommon>
        </div>
      ) : null}
    </section>
  );
}

function ExtensionStatusLine({ extension }: { extension: RentalExtension }) {
  const to = formatDateOnly(extension.new_end_date);
  const text = {
    PENDING: T.EXTEND_PENDING(extension.months, to),
    APPROVED: T.EXTEND_APPROVED(extension.months, to, formatCurrencyVND(Number(extension.amount))),
    PAID: T.EXTEND_PAID(to),
    REJECTED: T.EXTEND_REJECTED(extension.reject_reason),
    EXPIRED: T.EXTEND_EXPIRED,
  }[extension.status];
  const tone =
    extension.status === "PAID"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : extension.status === "REJECTED" || extension.status === "EXPIRED"
        ? "border-rose-200 bg-rose-50 text-rose-700"
        : "border-amber-200 bg-amber-50 text-amber-800";
  return <p className={`rounded-lg border px-3 py-2 ${tone}`}>{text}</p>;
}
