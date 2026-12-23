import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCommon, ButtonCommon, ModalCommon, TextareaCommon, TextFieldCommon } from "@/components/common";
import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { ProofImageUploader } from "@/features/staff/components/ProofImageUploader";
import { formatCurrencyVND, formatDateOnly, formatDateTime } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { adminClosingsApi } from "../api/adminClosingsApi";
import { LoadState } from "../components/contracts/LoadState";
import { FlowSteps } from "@/features/rentals/components/FlowSteps";
import { closingSteps } from "@/features/rentals/utils/flowSteps";
import type { AdminClosing, DepositSettlement, RentalReturnRecord, ReturnStatus, SettlementStatus } from "../types/closing";

const T = LABELS.adminClosings;
const QUERY_KEY = ["admin-closings"];
const RETURN_VARIANT: Record<ReturnStatus, BadgeVariant> = {
  PENDING: "warning",
  CONFIRMED: "success",
  DISPUTED: "error",
  RESOLVED: "info",
};
const SETTLEMENT_VARIANT: Record<SettlementStatus, BadgeVariant> = {
  REFUNDING: "warning",
  AWAITING_PAYMENT: "warning",
  COMPLETED: "success",
};
const money = (value: string) => formatCurrencyVND(Number(value));

/** Bước 7-8 phía quản lý: phản hồi ý kiến về biên bản thu hồi, lập phiếu quyết toán và hoàn cọc. */
export function AdminClosingsPage() {
  const [tab, setTab] = useState("open");
  const [settling, setSettling] = useState<AdminClosing | null>(null);
  const [manual, setManual] = useState<DepositSettlement | null>(null);
  const closings = useQuery({ queryKey: [...QUERY_KEY, tab], queryFn: () => adminClosingsApi.list(tab) });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold tracking-tight text-surface-900">{T.TITLE}</h1>
        <p className="mt-1 text-sm text-surface-500">{T.DESCRIPTION}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {T.TABS.map((item) => (
          <ButtonCommon
            key={item.value}
            size="sm"
            variant={tab === item.value ? "primary" : "outline"}
            onClick={() => setTab(item.value)}
          >
            {item.label}
          </ButtonCommon>
        ))}
      </div>

      {closings.isError || closings.isLoading ? (
        <LoadState isError={closings.isError} onRetry={() => void closings.refetch()} />
      ) : closings.data?.length === 0 ? (
        <p className="rounded-xl border border-surface-200 bg-white p-12 text-center text-sm text-surface-500">{T.EMPTY}</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {closings.data?.map((closing) => (
            <ClosingCard
              key={closing.id}
              closing={closing}
              onSettle={() => setSettling(closing)}
              onManualRefund={setManual}
            />
          ))}
        </div>
      )}

      <SettleModal closing={settling} onClose={() => setSettling(null)} />
      <ManualRefundModal settlement={manual} onClose={() => setManual(null)} />
    </div>
  );
}

function ClosingCard({
  closing,
  onSettle,
  onManualRefund,
}: {
  closing: AdminClosing;
  onSettle: () => void;
  onManualRefund: (settlement: DepositSettlement) => void;
}) {
  const record = closing.return_record;
  const settlement = closing.settlement;
  return (
    <article className="space-y-3 rounded-xl border border-surface-200 bg-white p-4 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-surface-900">
            {closing.contract_code} · {closing.order_code}
          </p>
          <p className="text-xs text-surface-500">
            {closing.customer_name} · {closing.customer_phone} · {T.ENDED(formatDateOnly(closing.end_date))}
          </p>
        </div>
        {settlement ? (
          <BadgeCommon variant={SETTLEMENT_VARIANT[settlement.status]} size="sm">
            {settlement.status_display}
          </BadgeCommon>
        ) : record ? (
          <BadgeCommon variant={RETURN_VARIANT[record.status]} size="sm">
            {record.status_display}
          </BadgeCommon>
        ) : null}
      </div>

      <FlowSteps steps={closingSteps(closing.end_date, closing, true)} />

      {closing.buyouts?.length ? (
        <ul className="space-y-1 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-800">
          {closing.buyouts.map((buyout) => (
            <li key={buyout.id}>
              {T.BOUGHT(
                buyout.items.map((item) => item.asset_code).join(", "),
                money(buyout.amount),
                buyout.payment_choice_display,
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {record ? (
        <ReturnSection record={record} />
      ) : closing.buyouts?.length ? null : (
        <p className="text-surface-500">{T.NO_RETURN}</p>
      )}

      {settlement ? (
        <SettlementSection settlement={settlement} onManualRefund={() => onManualRefund(settlement)} />
      ) : closing.blockers.length ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
          {T.BLOCKERS(closing.blockers.join("; "))}
        </p>
      ) : (
        <div className="flex justify-end">
          <ButtonCommon size="sm" onClick={onSettle}>
            {T.SETTLE}
          </ButtonCommon>
        </div>
      )}
    </article>
  );
}

function ReturnSection({ record }: { record: RentalReturnRecord }) {
  const queryClient = useQueryClient();
  const [response, setResponse] = useState("");
  const resolve = useMutation({
    mutationFn: adminClosingsApi.resolve,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
    meta: { silentError: true, successMessage: MESSAGES.RETURN_RESOLVED },
  });

  return (
    <div className="space-y-2">
      <p className="font-medium text-surface-800">{T.RETURN_TITLE(formatDateOnly(record.created_at))}</p>
      <ul className="space-y-1 text-surface-700">
        {record.items.map((item) => (
          <li key={item.asset} className="flex items-center gap-2">
            {item.photo ? (
              <a href={item.photo} target="_blank" rel="noreferrer">
                <img src={item.photo} alt={item.asset_code} className="h-10 w-10 rounded object-cover" />
              </a>
            ) : null}
            <span className={item.condition === "GOOD" ? "" : "font-medium text-amber-800"}>
              {T.ITEM(item.asset_code, item.plant_name, item.condition_display)}
              {item.notes ? ` · ${item.notes}` : ""}
            </span>
          </li>
        ))}
      </ul>
      {record.status === "PENDING" ? (
        <p className="text-xs text-surface-500">{T.CONFIRM_DEADLINE(formatDateTime(record.confirm_deadline))}</p>
      ) : null}
      {record.dispute_reason ? <p className="text-rose-700">{T.DISPUTE(record.dispute_reason)}</p> : null}
      {record.dispute_response ? <p className="text-surface-700">{T.RESPONSE(record.dispute_response)}</p> : null}
      {record.status === "DISPUTED" ? (
        <div className="space-y-2">
          <TextareaCommon
            id={`return-response-${record.id}`}
            label={T.RESPONSE_LABEL}
            rows={2}
            maxLength={1000}
            value={response}
            onChange={(event) => setResponse(event.target.value)}
          />
          <p className="text-xs text-surface-500">{T.RESPONSE_HELP}</p>
          {resolve.error ? (
            <p role="alert" className="text-xs text-rose-600">
              {getApiErrorMessage(resolve.error)}
            </p>
          ) : null}
          <div className="flex justify-end">
            <ButtonCommon
              size="sm"
              disabled={!response.trim()}
              isLoading={resolve.isPending}
              onClick={() => resolve.mutate({ returnId: record.id, response: response.trim() })}
            >
              {T.RESOLVE}
            </ButtonCommon>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SettlementLines({ settlement }: { settlement: DepositSettlement }) {
  return (
    <dl className="space-y-1">
      <Line label={T.DEPOSIT} value={money(settlement.deposit_amount)} />
      {Number(settlement.rent_owed) > 0 ? <Line label={T.RENT} value={`−${money(settlement.rent_owed)}`} /> : null}
      {Number(settlement.buyout_amount ?? 0) > 0 ? (
        <Line label={T.BUYOUT} value={`−${money(settlement.buyout_amount ?? "0")}`} />
      ) : null}
      {settlement.compensation_lines.map((line) => (
        <Line
          key={line.asset_code}
          label={T.COMPENSATION_LINE(line.asset_code, line.plant_name, line.severity)}
          value={`−${money(line.amount)}`}
        />
      ))}
      {Number(settlement.amount_due) > 0 ? (
        <Line label={T.DUE} value={money(settlement.amount_due)} strong />
      ) : (
        <Line label={T.REFUND} value={money(settlement.refund_amount)} strong />
      )}
    </dl>
  );
}

function SettlementSection({ settlement, onManualRefund }: { settlement: DepositSettlement; onManualRefund: () => void }) {
  const queryClient = useQueryClient();
  const refund = useMutation({
    mutationFn: adminClosingsApi.refundVNPay,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
    meta: { silentError: true, successMessage: MESSAGES.DEPOSIT_REFUNDED },
  });

  return (
    <div className="space-y-2 rounded-lg border border-surface-200 bg-surface-50 p-3">
      <SettlementLines settlement={settlement} />
      {settlement.status === "REFUNDING" ? (
        <>
          {settlement.refund_due_date ? (
            <p className="text-xs text-surface-600">{T.REFUND_DUE(formatDateOnly(settlement.refund_due_date))}</p>
          ) : null}
          {refund.error ? (
            <p role="alert" className="text-xs text-rose-600">
              {getApiErrorMessage(refund.error)}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <ButtonCommon size="sm" variant="outline" onClick={onManualRefund}>
              {T.REFUND_MANUAL}
            </ButtonCommon>
            <ButtonCommon size="sm" isLoading={refund.isPending} onClick={() => refund.mutate(settlement.id)}>
              {T.REFUND_VNPAY}
            </ButtonCommon>
          </div>
        </>
      ) : null}
      {settlement.status === "AWAITING_PAYMENT" ? (
        <p className="text-xs text-amber-800">{T.PAYMENT_DUE(formatDateOnly(settlement.payment_due_date))}</p>
      ) : null}
      {settlement.status === "COMPLETED" && settlement.refund_processed_at ? (
        <p className="text-xs text-emerald-700">
          {T.DONE(settlement.refund_method_display, formatDateTime(settlement.refund_processed_at))}
          {settlement.refund_receipt ? (
            <>
              {" · "}
              <a href={settlement.refund_receipt} target="_blank" rel="noreferrer" className="underline">
                {T.RECEIPT_LINK}
              </a>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

function SettleModal({ closing, onClose }: { closing: AdminClosing | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState("");
  const settle = useMutation({
    mutationFn: adminClosingsApi.settle,
    onSuccess: () => {
      setNotes("");
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      onClose();
    },
    meta: { silentError: true, successMessage: MESSAGES.SETTLEMENT_CREATED },
  });

  return (
    <ModalCommon open={Boolean(closing)} onClose={onClose} title={closing ? T.SETTLE_TITLE(closing.contract_code) : ""}>
      {closing ? (
        <div className="space-y-3 text-sm">
          <p className="text-surface-700">
            {T.DEPOSIT}: <span className="font-semibold">{money(closing.deposit_amount)}</span>
          </p>
          <p className="text-xs text-surface-500">{T.SETTLE_HELP}</p>
          <TextFieldCommon
            id="settlement-notes"
            label={T.SETTLE_NOTES}
            maxLength={1000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          {settle.error ? (
            <p role="alert" className="text-xs text-rose-600">
              {getApiErrorMessage(settle.error)}
            </p>
          ) : null}
          <div className="flex justify-end">
            <ButtonCommon
              isLoading={settle.isPending}
              onClick={() => settle.mutate({ contractId: closing.id, notes: notes.trim() })}
            >
              {T.SETTLE}
            </ButtonCommon>
          </div>
        </div>
      ) : null}
    </ModalCommon>
  );
}

function ManualRefundModal({ settlement, onClose }: { settlement: DepositSettlement | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [receipt, setReceipt] = useState("");
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const refund = useMutation({
    mutationFn: adminClosingsApi.refundManually,
    onSuccess: () => {
      setReceipt("");
      setNotes("");
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      onClose();
    },
    meta: { silentError: true, successMessage: MESSAGES.DEPOSIT_REFUNDED },
  });

  return (
    <ModalCommon open={Boolean(settlement)} onClose={onClose} title={T.MANUAL_TITLE}>
      {settlement ? (
        <div className="space-y-3 text-sm">
          <p className="text-surface-600">{T.MANUAL_HELP}</p>
          <p className="font-semibold text-surface-900">
            {T.REFUND}: {money(settlement.refund_amount)}
          </p>
          {settlement.refund_account_number ? (
            <section
              aria-label={T.CUSTOMER_ACCOUNT}
              className="space-y-1 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3"
            >
              <p className="font-medium text-emerald-900">{T.CUSTOMER_ACCOUNT}</p>
              <dl className="space-y-1">
                <Line label={T.ACCOUNT_BANK} value={settlement.refund_bank_name ?? ""} />
                <Line label={T.ACCOUNT_NUMBER} value={settlement.refund_account_number} strong />
                <Line label={T.ACCOUNT_HOLDER} value={settlement.refund_account_holder ?? ""} />
              </dl>
              {settlement.refund_account_updated_at ? (
                <p className="text-xs text-surface-500">
                  {T.ACCOUNT_UPDATED(formatDateTime(settlement.refund_account_updated_at))}
                </p>
              ) : null}
            </section>
          ) : (
            <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800">
              {T.NO_CUSTOMER_ACCOUNT}
            </p>
          )}
          <ProofImageUploader
            id="refund-receipt"
            label={T.RECEIPT}
            value={receipt}
            onChange={setReceipt}
            onUploadingChange={setUploading}
            disabled={refund.isPending}
          />
          <TextFieldCommon
            id="refund-notes"
            label={T.MANUAL_NOTES}
            maxLength={500}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          {refund.error ? (
            <p role="alert" className="text-xs text-rose-600">
              {getApiErrorMessage(refund.error)}
            </p>
          ) : null}
          <div className="flex justify-end">
            <ButtonCommon
              disabled={!receipt || uploading}
              isLoading={refund.isPending}
              onClick={() =>
                refund.mutate({ settlementId: settlement.id, receipt_image: receipt, notes: notes.trim() })
              }
            >
              {T.MANUAL_SUBMIT}
            </ButtonCommon>
          </div>
        </div>
      ) : null}
    </ModalCommon>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "font-semibold text-surface-900" : "text-surface-700"}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
