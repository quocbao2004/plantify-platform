import { nowDate } from "@/utils/clock";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ButtonCommon, TextareaCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import type { RentalExtension } from "@/features/admin/types";
import { formatCurrencyVND, formatDateOnly } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { rentalsApi } from "../api/rentalsApi";

const T = LABELS.rentals;
const OPEN = ["PENDING", "APPROVED"];

function addDays(value: string, days: number) {
  if (!value) return "";
  const date = new Date(value + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function firstMonthEnd(value: string) {
  if (!value) return "";
  const date = new Date(value + "T00:00:00Z");
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay) - 1);
  return date.toISOString().slice(0, 10);
}

/** Cuối kỳ thuê (BR-20, BR-21): khách gửi gia hạn, cửa hàng duyệt, khách trả kỳ mới qua VNPay. */
export function ExtensionPanel({ contractId }: { contractId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["rental-extensions", contractId];
  const extensions = useQuery({
    queryKey,
    queryFn: () => rentalsApi.extensions(contractId),
    meta: { silentError: true },
  });
  const [selectedStart, setSelectedStart] = useState("");
  const [selectedEnd, setSelectedEnd] = useState("");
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
  const start = selectedStart || data?.earliest_start_date || "";
  const end = selectedEnd || firstMonthEnd(start);
  const validDates = Boolean(data && start >= data.earliest_start_date && end >= addDays(start, 6));
  const quote = useQuery({
    queryKey: ["rental-extension-quote", contractId, start, end],
    queryFn: () => rentalsApi.extensionQuote(contractId, start, end),
    enabled: validDates,
    retry: false,
    meta: { silentError: true },
  });
  if (!data) return null;
  const latest: RentalExtension | undefined = data.data[0];
  const open = latest && OPEN.includes(latest.status) ? latest : undefined;
  // So theo ngày giờ máy khách (giờ Việt Nam), không theo UTC.
  const today = nowDate().toLocaleDateString("sv-SE");
  const canAsk = !open && today <= data.request_deadline;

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
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span>{T.EXTEND_START}</span>
              <input type="date" className="block w-full rounded-lg border border-surface-300 bg-white p-2"
                min={data.earliest_start_date} value={start}
                onChange={(event) => { setSelectedStart(event.target.value); setSelectedEnd(""); }} />
            </label>
            <label className="space-y-1">
              <span>{T.EXTEND_END}</span>
              <input type="date" className="block w-full rounded-lg border border-surface-300 bg-white p-2"
                min={addDays(start, 6)} value={end} onChange={(event) => setSelectedEnd(event.target.value)} />
            </label>
          </div>
          {start > data.earliest_start_date && <p className="text-xs text-amber-700">{T.EXTEND_GAP}</p>}
          {!validDates && <p className="text-xs text-rose-700">Vui lòng chọn khoảng gia hạn hợp lệ, tối thiểu 7 ngày.</p>}
          {quote.data && validDates && (
            <p className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
              {T.EXTEND_PRICE}: <strong>{formatCurrencyVND(Number(quote.data.amount))}</strong>
              {" · "}{T.EXTEND_DURATION(quote.data.months, quote.data.days)}
            </p>
          )}
          {quote.isError && validDates && <p role="alert" className="text-xs text-rose-700">{getApiErrorMessage(quote.error)}</p>}
          {send.isError && <p role="alert" className="text-xs text-rose-700">{getApiErrorMessage(send.error)}</p>}
          <TextareaCommon label={T.EXTEND_NOTE} value={note} onChange={(event) => setNote(event.target.value)} rows={2} />
          <ButtonCommon
            size="sm"
            isLoading={send.isPending}
            disabled={!validDates || !quote.isSuccess || quote.isFetching}
            onClick={() => send.mutate({ contractId, start_date: start, end_date: end, note: note.trim() })}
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
    PENDING: T.EXTEND_PENDING_DATE(to),
    APPROVED: T.EXTEND_APPROVED_DATE(to, formatCurrencyVND(Number(extension.amount))),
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
