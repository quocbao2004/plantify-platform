import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PhoneCall } from "lucide-react";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { SelectCommon } from "@/components/common";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { formatCurrencyVND, formatDateOnly, formatDateTime } from "@/utils";
import { adminInvoicesApi, type ManualPaymentMethod } from "../api/adminInvoicesApi";
import { LoadState } from "../components/contracts/LoadState";
import type { AdminRentalInvoice, InvoiceStatus } from "../types/invoice";

const T = LABELS.adminInvoices;
const QUERY_KEY = ["admin-invoices"];
const STATUS_VARIANT: Record<InvoiceStatus, BadgeVariant> = {
  SCHEDULED: "default",
  ISSUED: "warning",
  PAID: "success",
  CANCELLED: "default",
};

export function AdminInvoicesPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("OVERDUE");
  const [recording, setRecording] = useState<AdminRentalInvoice | null>(null);
  const [method, setMethod] = useState<ManualPaymentMethod>("BANK_TRANSFER");
  const [note, setNote] = useState("");
  const invoices = useQuery({ queryKey: [...QUERY_KEY, tab], queryFn: () => adminInvoicesApi.list(tab) });

  const record = useMutation({
    mutationFn: adminInvoicesApi.recordPayment,
    onSuccess: () => {
      setRecording(null);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ["admin-sidebar-counts"] });
    },
    meta: { successMessage: MESSAGES.INVOICE_PAYMENT_RECORDED },
  });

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

      {invoices.isError || invoices.isLoading ? (
        <LoadState isError={invoices.isError} onRetry={() => void invoices.refetch()} />
      ) : invoices.data?.length === 0 ? (
        <p className="rounded-xl border border-surface-200 bg-white p-12 text-center text-sm text-surface-500">{T.EMPTY}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {invoices.data?.map((invoice) => (
            <article key={invoice.id} className="space-y-2 rounded-xl border border-surface-200 bg-white p-4 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-surface-900">
                    {invoice.invoice_code} · {invoice.contract_code}
                  </p>
                  <p className="text-xs text-surface-500">
                    {invoice.customer_name} · {invoice.customer_phone}
                  </p>
                </div>
                <BadgeCommon variant={invoice.days_overdue > 0 ? "error" : STATUS_VARIANT[invoice.status]} size="sm">
                  {invoice.days_overdue > 0 ? T.OVERDUE(invoice.days_overdue) : invoice.status_display}
                </BadgeCommon>
              </div>
              <p className="text-surface-700">
                {T.PERIOD(invoice.period_number, formatDateOnly(invoice.period_start), formatDateOnly(invoice.period_end))}
              </p>
              <p className="text-surface-700">
                {T.AMOUNT}: <span className="font-semibold">{formatCurrencyVND(Number(invoice.amount))}</span>
              </p>
              <p className="text-surface-500">
                {invoice.status === "PAID" && invoice.paid_at
                  ? T.PAID_ON(formatDateTime(invoice.paid_at), T.METHODS[invoice.payment_method] ?? invoice.payment_method)
                  : invoice.status === "SCHEDULED"
                    ? T.ISSUES_ON(formatDateOnly(invoice.issue_date))
                    : T.DUE(formatDateOnly(invoice.due_date))}
              </p>
              <div className="flex flex-wrap gap-2">
                {invoice.status === "ISSUED" && invoice.needs_call ? (
                  <BadgeCommon variant="warning" size="sm">
                    <PhoneCall className="mr-1 inline h-3 w-3" aria-hidden="true" />
                    {T.NEEDS_CALL}
                  </BadgeCommon>
                ) : null}
                {invoice.terminated_for_debt_at ? (
                  <BadgeCommon variant="error" size="sm">
                    {T.TERMINATED}
                  </BadgeCommon>
                ) : invoice.care_suspended_at ? (
                  <BadgeCommon variant="error" size="sm">
                    {T.CARE_SUSPENDED}
                  </BadgeCommon>
                ) : null}
              </div>
              {invoice.status === "ISSUED" ? (
                <div className="flex justify-end">
                  <ButtonCommon
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setMethod("BANK_TRANSFER");
                      setNote("");
                      setRecording(invoice);
                    }}
                  >
                    {T.RECORD}
                  </ButtonCommon>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}

      <ModalCommon open={Boolean(recording)} onClose={() => setRecording(null)} title={T.RECORD_TITLE}>
        <div className="space-y-3">
          <p className="text-sm text-surface-500">{T.RECORD_HELP}</p>
          {recording ? (
            <p className="text-sm font-medium text-surface-900">
              {recording.invoice_code} · {formatCurrencyVND(Number(recording.amount))}
            </p>
          ) : null}
          <SelectCommon
            label={T.RECORD_METHOD}
            value={method}
            onChange={(event) => setMethod(event.target.value as ManualPaymentMethod)}
            options={[
              { value: "BANK_TRANSFER", label: T.METHODS.BANK_TRANSFER },
              { value: "CASH", label: T.METHODS.CASH },
            ]}
          />
          <TextareaCommon label={T.RECORD_NOTE} value={note} onChange={(event) => setNote(event.target.value)} rows={2} />
          <div className="flex justify-end">
            <ButtonCommon
              isLoading={record.isPending}
              onClick={() => recording && record.mutate({ id: recording.id, method, note: note.trim() })}
            >
              {T.RECORD_CONFIRM}
            </ButtonCommon>
          </div>
        </div>
      </ModalCommon>
    </div>
  );
}
