import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import type { RefundAccount } from "@/types/refund";
import { formatDateTime } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { ButtonCommon } from "./ButtonCommon";
import { TextFieldCommon } from "./TextFieldCommon";

const T = LABELS.refunds;

interface RefundAccountFormProps {
  id: string;
  account: RefundAccount;
  updatedAt?: string | null;
  onSave: (account: RefundAccount) => Promise<unknown>;
}

/** Khách khai tài khoản nhận tiền, dùng khi VNPay không hoàn được. */
export function RefundAccountForm({ id, account, updatedAt, onSave }: RefundAccountFormProps) {
  const saved = Boolean(account.account_number);
  const [editing, setEditing] = useState(!saved);
  const [bank, setBank] = useState(account.bank_name);
  const [number, setNumber] = useState(account.account_number);
  const [holder, setHolder] = useState(account.account_holder);
  const save = useMutation({
    mutationFn: onSave,
    onSuccess: () => setEditing(false),
    meta: { silentError: true, successMessage: MESSAGES.REFUND_ACCOUNT_SAVED },
  });
  const digits = number.replace(/\s/g, "");
  const valid = bank.trim() && holder.trim() && /^\d{6,20}$/.test(digits);

  return (
    <section aria-label={T.ACCOUNT_TITLE} className="space-y-2 rounded-lg border border-surface-200 bg-white p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-surface-900">{T.ACCOUNT_TITLE}</p>
          <p className="text-xs text-surface-500">{T.ACCOUNT_HELP}</p>
        </div>
        {saved && !editing ? (
          <ButtonCommon size="sm" variant="outline" onClick={() => setEditing(true)}>
            {T.ACCOUNT_EDIT}
          </ButtonCommon>
        ) : null}
      </div>

      {editing ? (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (valid) save.mutate({ bank_name: bank, account_number: digits, account_holder: holder });
          }}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <TextFieldCommon
              id={`refund-bank-${id}`}
              label={T.ACCOUNT_BANK}
              placeholder={T.ACCOUNT_BANK_PLACEHOLDER}
              maxLength={255}
              value={bank}
              onChange={(event) => setBank(event.target.value)}
            />
            <TextFieldCommon
              id={`refund-number-${id}`}
              label={T.ACCOUNT_NUMBER}
              inputMode="numeric"
              maxLength={30}
              value={number}
              onChange={(event) => setNumber(event.target.value)}
            />
          </div>
          <TextFieldCommon
            id={`refund-holder-${id}`}
            label={T.ACCOUNT_HOLDER}
            placeholder={T.ACCOUNT_HOLDER_PLACEHOLDER}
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
              {T.ACCOUNT_SAVE}
            </ButtonCommon>
          </div>
        </form>
      ) : (
        <>
          <RefundAccountLines account={account} />
          {updatedAt ? <p className="text-xs text-surface-500">{T.ACCOUNT_SAVED_AT(formatDateTime(updatedAt))}</p> : null}
        </>
      )}
    </section>
  );
}

export function RefundAccountLines({ account }: { account: RefundAccount }) {
  return (
    <dl className="space-y-1 text-surface-700">
      {[
        [T.ACCOUNT_BANK, account.bank_name],
        [T.ACCOUNT_NUMBER, account.account_number],
        [T.ACCOUNT_HOLDER, account.account_holder],
      ].map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3">
          <dt>{label}</dt>
          <dd className="font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
