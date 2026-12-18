import { useMutation } from "@tanstack/react-query";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import type { InvoiceStatus, RentalInvoice } from "@/features/admin/types/invoice";
import { formatCurrencyVND, formatDateOnly, formatDateTime } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { rentalsApi } from "../api/rentalsApi";
import type { CustomerRentalContract } from "../types";

const T = LABELS.rentals;
const VARIANT: Record<InvoiceStatus, BadgeVariant> = {
  SCHEDULED: "default",
  ISSUED: "warning",
  PAID: "success",
  CANCELLED: "default",
};

/** Hóa đơn hằng tháng (BR-12) và trạng thái nợ quá hạn (BR-13) của một hợp đồng trả theo tháng. */
export function InvoicePanel({ contract }: { contract: CustomerRentalContract }) {
  const pay = useMutation({
    mutationFn: rentalsApi.payInvoice,
    onSuccess: (url) => window.location.assign(url),
    meta: { silentError: true },
  });
  const invoices = contract.invoices ?? [];
  if (invoices.length === 0) return null;
  const canPay = contract.status === "ACTIVE" || contract.status === "SETTLING";
  const anyLate = invoices.some((invoice) => invoice.days_overdue > 0);

  return (
    <section aria-label={T.INVOICE_TITLE} className="space-y-3 rounded-xl border border-surface-200 bg-white p-4 text-sm">
      <div>
        <h3 className="font-semibold text-surface-900">{T.INVOICE_TITLE}</h3>
        <p className="text-xs text-surface-500">{T.INVOICE_HELP}</p>
      </div>

      {contract.terminated_for_debt_at ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
          {T.TERMINATED_FOR_DEBT}
        </p>
      ) : contract.care_suspended_at ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
          {T.CARE_SUSPENDED}
        </p>
      ) : anyLate ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">{T.INVOICE_LATE_RULES}</p>
      ) : null}

      <ul className="divide-y divide-surface-100">
        {invoices.map((invoice) => (
          <InvoiceRow
            key={invoice.id}
            invoice={invoice}
            canPay={canPay}
            paying={pay.isPending && pay.variables === invoice.id}
            onPay={() => pay.mutate(invoice.id)}
          />
        ))}
      </ul>
      {pay.isError ? (
        <p role="alert" className="text-xs text-rose-600">
          {getApiErrorMessage(pay.error)}
        </p>
      ) : null}
    </section>
  );
}

function InvoiceRow({
  invoice,
  canPay,
  paying,
  onPay,
}: {
  invoice: RentalInvoice;
  canPay: boolean;
  paying: boolean;
  onPay: () => void;
}) {
  const when =
    invoice.status === "PAID" && invoice.paid_at
      ? T.INVOICE_PAID(formatDateTime(invoice.paid_at))
      : invoice.status === "SCHEDULED"
        ? T.INVOICE_ISSUES_ON(formatDateOnly(invoice.issue_date))
        : T.INVOICE_DUE(formatDateOnly(invoice.due_date));
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <div>
        <p className="font-medium text-surface-900">
          {T.INVOICE_PERIOD(invoice.period_number, formatDateOnly(invoice.period_start), formatDateOnly(invoice.period_end))}
        </p>
        <p className="text-xs text-surface-500">
          {invoice.invoice_code} · {when}
          {invoice.days_overdue > 0 ? (
            <span className="font-medium text-rose-600"> · {T.INVOICE_OVERDUE(invoice.days_overdue)}</span>
          ) : null}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <span className="font-semibold text-surface-900">{formatCurrencyVND(Number(invoice.amount))}</span>
        <BadgeCommon variant={invoice.days_overdue > 0 ? "error" : VARIANT[invoice.status]} size="sm">
          {invoice.status_display}
        </BadgeCommon>
        {invoice.status === "ISSUED" && canPay ? (
          <ButtonCommon size="sm" isLoading={paying} onClick={onPay}>
            {T.INVOICE_PAY}
          </ButtonCommon>
        ) : null}
      </div>
    </li>
  );
}
