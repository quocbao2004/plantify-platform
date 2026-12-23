import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ButtonCommon, TextFieldCommon, TextareaCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import type { ContractClosing, DepositSettlement, RentalReturnRecord } from "@/features/admin/types";
import { formatCurrencyVND, formatDateOnly, formatDateTime } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { rentalsApi } from "../api/rentalsApi";
import { closingSteps } from "../utils/flowSteps";
import { FlowSteps } from "./FlowSteps";

const T = LABELS.rentals;

/** Bước 7-8: biên bản thu hồi khách xác nhận, rồi phiếu quyết toán cọc. */
export function ClosingPanel({
  contractId,
  endDate,
  settling = true,
}: {
  contractId: string;
  endDate?: string;
  /** Hợp đồng đã sang quyết toán (không còn ACTIVE). */
  settling?: boolean;
}) {
  const queryClient = useQueryClient();
  const queryKey = ["rental-closing", contractId];
  const closing = useQuery({ queryKey, queryFn: () => rentalsApi.closing(contractId), meta: { silentError: true } });
  const done = (data: ContractClosing) => queryClient.setQueryData(queryKey, data);
  const [disputing, setDisputing] = useState(false);
  const [reason, setReason] = useState("");

  const confirm = useMutation({
    mutationFn: rentalsApi.confirmReturn,
    onSuccess: done,
    meta: { silentError: true, successMessage: MESSAGES.RETURN_CONFIRMED },
  });
  const dispute = useMutation({
    mutationFn: rentalsApi.disputeReturn,
    onSuccess: (data) => {
      setDisputing(false);
      done(data);
    },
    meta: { silentError: true, successMessage: MESSAGES.RETURN_DISPUTED },
  });

  const record = closing.data?.return_record;
  const settlement = closing.data?.settlement;
  if (!closing.data) return null;
  const steps = <FlowSteps steps={closingSteps(endDate, closing.data, settling)} />;
  if (!record) {
    if (!settling) {
      // Đã hết hạn, nhân viên chưa tới lấy cây: chỉ hiện các bước và ngày hẹn.
      return (
        <section aria-label={T.CLOSING_TITLE} className="space-y-3 rounded-xl border border-surface-200 bg-white p-4 text-sm">
          <h3 className="font-semibold text-surface-900">{T.CLOSING_TITLE}</h3>
          {steps}
        </section>
      );
    }
    // Khách mua lại hết cây (BR-22): không có biên bản thu hồi, chỉ còn quyết toán cọc.
    return (
      <section aria-label={T.CLOSING_TITLE} className="space-y-3 rounded-xl border border-surface-200 bg-white p-4 text-sm">
        <h3 className="font-semibold text-surface-900">{T.CLOSING_TITLE}</h3>
        {steps}
        <p className="text-emerald-700">{T.BUYOUT_ALL_DONE}</p>
        {settlement ? (
          <SettlementSummary contractId={contractId} settlement={settlement} />
        ) : (
          <p className="text-surface-500">{T.SETTLE_WAITING}</p>
        )}
      </section>
    );
  }
  const error = confirm.error ?? dispute.error;

  return (
    <section aria-label={T.CLOSING_TITLE} className="space-y-3 rounded-xl border border-surface-200 bg-white p-4 text-sm">
      <h3 className="font-semibold text-surface-900">{T.CLOSING_TITLE}</h3>
      {steps}
      <ReturnRecord record={record} />

      {record.status === "PENDING" ? (
        <div className="space-y-2">
          <p className="text-surface-600">{T.RETURN_CONFIRM_HELP(formatDateTime(record.confirm_deadline))}</p>
          {disputing ? (
            <div className="space-y-2">
              <TextareaCommon
                id={`return-dispute-${contractId}`}
                label={T.RETURN_DISPUTE_LABEL}
                rows={2}
                maxLength={1000}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
              <div className="flex justify-end gap-2">
                <ButtonCommon size="sm" variant="outline" onClick={() => setDisputing(false)}>
                  {LABELS.common.CLOSE}
                </ButtonCommon>
                <ButtonCommon
                  size="sm"
                  disabled={!reason.trim()}
                  isLoading={dispute.isPending}
                  onClick={() => dispute.mutate({ contractId, reason: reason.trim() })}
                >
                  {T.RETURN_DISPUTE_SEND}
                </ButtonCommon>
              </div>
            </div>
          ) : (
            <div className="flex justify-end gap-2">
              <ButtonCommon size="sm" variant="outline" onClick={() => setDisputing(true)}>
                {T.RETURN_DISPUTE}
              </ButtonCommon>
              <ButtonCommon size="sm" isLoading={confirm.isPending} onClick={() => confirm.mutate(contractId)}>
                {T.RETURN_CONFIRM}
              </ButtonCommon>
            </div>
          )}
        </div>
      ) : (
        <ReturnOutcome record={record} />
      )}

      {error ? (
        <p role="alert" className="text-xs text-rose-600">
          {getApiErrorMessage(error)}
        </p>
      ) : null}

      {settlement ? (
        <SettlementSummary contractId={contractId} settlement={settlement} />
      ) : record.status === "PENDING" ? null : (
        <p className="text-surface-500">{T.SETTLE_WAITING}</p>
      )}
    </section>
  );
}

function ReturnRecord({ record }: { record: RentalReturnRecord }) {
  return (
    <div className="space-y-1">
      <p className="text-surface-700">{T.RETURN_RECORDED(formatDateOnly(record.created_at))}</p>
      <ul className="space-y-1">
        {record.items.map((item) => (
          <li key={item.asset} className="flex items-center gap-2 text-surface-700">
            {item.photo ? (
              <a href={item.photo} target="_blank" rel="noreferrer">
                <img src={item.photo} alt={item.asset_code} className="h-10 w-10 rounded object-cover" />
              </a>
            ) : null}
            <span className={item.condition === "GOOD" ? "" : "font-medium text-amber-800"}>
              {T.RETURN_ITEM(item.asset_code, item.plant_name, item.condition_display)}
              {item.notes ? ` · ${item.notes}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ReturnOutcome({ record }: { record: RentalReturnRecord }) {
  if (record.status === "CONFIRMED") {
    return <p className="text-emerald-700">{record.auto_confirmed ? T.RETURN_AUTO_CONFIRMED : T.RETURN_CONFIRMED}</p>;
  }
  return (
    <div className="space-y-1">
      <p className="text-amber-800">{T.RETURN_DISPUTED(record.dispute_reason)}</p>
      {record.dispute_response ? <p className="text-surface-700">{T.RETURN_RESPONSE(record.dispute_response)}</p> : null}
    </div>
  );
}

function SettlementSummary({ contractId, settlement }: { contractId: string; settlement: DepositSettlement }) {
  const pay = useMutation({
    mutationFn: rentalsApi.paySettlement,
    onSuccess: (url) => window.location.assign(url),
    meta: { silentError: true },
  });
  const money = (value: string) => formatCurrencyVND(Number(value));

  return (
    <div className="space-y-2 rounded-lg border border-surface-200 bg-surface-50 p-3">
      <p className="font-medium text-surface-900">{T.SETTLE_TITLE}</p>
      <dl className="space-y-1">
        <Row label={T.SETTLE_DEPOSIT} value={money(settlement.deposit_amount)} />
        {Number(settlement.rent_owed) > 0 ? <Row label={T.SETTLE_RENT} value={`−${money(settlement.rent_owed)}`} /> : null}
        {Number(settlement.buyout_amount ?? 0) > 0 ? (
          <Row label={T.SETTLE_BUYOUT} value={`−${money(settlement.buyout_amount ?? "0")}`} />
        ) : null}
        {settlement.compensation_lines.map((line) => (
          <Row
            key={line.asset_code}
            label={T.SETTLE_COMPENSATION_LINE(line.asset_code, line.plant_name, line.severity)}
            value={`−${money(line.amount)}`}
          />
        ))}
        {Number(settlement.amount_due) > 0 ? (
          <Row label={T.SETTLE_DUE} value={money(settlement.amount_due)} strong />
        ) : (
          <Row label={T.SETTLE_REFUND} value={money(settlement.refund_amount)} strong />
        )}
      </dl>

      {settlement.status === "REFUNDING" && settlement.refund_due_date ? (
        <p className="text-surface-600">{T.SETTLE_REFUND_PENDING(formatDateOnly(settlement.refund_due_date))}</p>
      ) : null}
      {settlement.status === "REFUNDING" ? <RefundAccountForm contractId={contractId} settlement={settlement} /> : null}
      {settlement.status === "AWAITING_PAYMENT" ? (
        <div className="space-y-2">
          <p className="text-amber-800">{T.SETTLE_PAY_HELP(formatDateOnly(settlement.payment_due_date))}</p>
          <ButtonCommon size="sm" isLoading={pay.isPending} onClick={() => pay.mutate(contractId)}>
            {T.SETTLE_PAY}
          </ButtonCommon>
          {pay.isError ? (
            <p role="alert" className="text-xs text-rose-600">
              {getApiErrorMessage(pay.error)}
            </p>
          ) : null}
        </div>
      ) : null}
      {settlement.status === "COMPLETED" ? (
        <p className="text-emerald-700">
          {settlement.refund_processed_at
            ? T.SETTLE_REFUNDED(settlement.refund_method_display, formatDateTime(settlement.refund_processed_at))
            : T.SETTLE_DONE}
        </p>
      ) : null}
    </div>
  );
}

function RefundAccountForm({ contractId, settlement }: { contractId: string; settlement: DepositSettlement }) {
  const queryClient = useQueryClient();
  const saved = Boolean(settlement.refund_account_number);
  const [editing, setEditing] = useState(!saved);
  const [bank, setBank] = useState(settlement.refund_bank_name ?? "");
  const [number, setNumber] = useState(settlement.refund_account_number ?? "");
  const [holder, setHolder] = useState(settlement.refund_account_holder ?? "");
  const save = useMutation({
    mutationFn: rentalsApi.saveRefundAccount,
    onSuccess: (data) => {
      queryClient.setQueryData(["rental-closing", contractId], data);
      setEditing(false);
    },
    meta: { silentError: true, successMessage: MESSAGES.REFUND_ACCOUNT_SAVED },
  });
  const digits = number.replace(/\s/g, "");
  const valid = bank.trim() && holder.trim() && /^\d{6,20}$/.test(digits);

  return (
    <section
      aria-label={T.REFUND_ACCOUNT_TITLE}
      className="space-y-2 rounded-lg border border-surface-200 bg-white p-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-surface-900">{T.REFUND_ACCOUNT_TITLE}</p>
          <p className="text-xs text-surface-500">{T.REFUND_ACCOUNT_HELP}</p>
        </div>
        {saved && !editing ? (
          <ButtonCommon size="sm" variant="outline" onClick={() => setEditing(true)}>
            {T.REFUND_ACCOUNT_EDIT}
          </ButtonCommon>
        ) : null}
      </div>

      {editing ? (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (valid) save.mutate({ contractId, bank_name: bank, account_number: digits, account_holder: holder });
          }}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <TextFieldCommon
              id={`refund-bank-${contractId}`}
              label={T.REFUND_ACCOUNT_BANK}
              placeholder={T.REFUND_ACCOUNT_BANK_PLACEHOLDER}
              maxLength={255}
              value={bank}
              onChange={(event) => setBank(event.target.value)}
            />
            <TextFieldCommon
              id={`refund-number-${contractId}`}
              label={T.REFUND_ACCOUNT_NUMBER}
              inputMode="numeric"
              maxLength={30}
              value={number}
              onChange={(event) => setNumber(event.target.value)}
            />
          </div>
          <TextFieldCommon
            id={`refund-holder-${contractId}`}
            label={T.REFUND_ACCOUNT_HOLDER}
            placeholder={T.REFUND_ACCOUNT_HOLDER_PLACEHOLDER}
            maxLength={255}
            value={holder}
            onChange={(event) => setHolder(event.target.value.toUpperCase())}
          />
          {save.isError ? (
            <p role="alert" className="text-xs text-rose-600">
              {getApiErrorMessage(save.error)}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            {saved ? (
              <ButtonCommon type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
                {LABELS.common.CLOSE}
              </ButtonCommon>
            ) : null}
            <ButtonCommon type="submit" size="sm" disabled={!valid} isLoading={save.isPending}>
              {T.REFUND_ACCOUNT_SAVE}
            </ButtonCommon>
          </div>
        </form>
      ) : (
        <>
          <dl className="space-y-1 text-surface-700">
            <Row label={T.REFUND_ACCOUNT_BANK} value={settlement.refund_bank_name ?? ""} />
            <Row label={T.REFUND_ACCOUNT_NUMBER} value={settlement.refund_account_number ?? ""} />
            <Row label={T.REFUND_ACCOUNT_HOLDER} value={settlement.refund_account_holder ?? ""} />
          </dl>
          {settlement.refund_account_updated_at ? (
            <p className="text-xs text-surface-500">
              {T.REFUND_ACCOUNT_SAVED_AT(formatDateTime(settlement.refund_account_updated_at))}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "font-semibold text-surface-900" : "text-surface-700"}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
