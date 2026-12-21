import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ReceiptText } from "lucide-react";
import {
  BadgeCommon,
  ButtonCommon,
  DateRangeCommon,
  EmptyState,
  LoadingOverlay,
  SelectCommon,
  type BadgeVariant,
} from "@/components/common";
import { LABELS } from "@/constants/labels";
import { useAuthStore } from "@/stores/authStore";
import { formatCurrencyVND, formatDateTime } from "@/utils";
import {
  paymentHistoryApi,
  type PaymentHistoryEntry,
  type PaymentHistoryFilters,
} from "../api/paymentHistoryApi";

const T = LABELS.paymentHistory;

const TYPE_OPTIONS = [
  { value: "", label: T.FILTER_ALL_TYPES },
  ...Object.entries(T.TYPES).map(([value, label]) => ({ value, label })),
];

const STATUS_OPTIONS = [
  { value: "", label: T.FILTER_ALL_STATUSES },
  ...Object.entries(T.STATUS_GROUPS).map(([value, label]) => ({ value, label })),
];

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  SUCCESS: "success",
  COMPLETED: "success",
  PENDING: "warning",
  APPROVED: "info",
  FAILED: "error",
  REJECTED: "error",
  CANCELLED: "neutral",
};

const EMPTY_FILTERS: PaymentHistoryFilters = { type: "", status: "", date_from: "", date_to: "" };

function statusLabel(row: PaymentHistoryEntry) {
  const labels = row.entry === "REFUND" ? T.REFUND_STATUS : T.PAYMENT_STATUS;
  return labels[row.status] ?? row.status_label;
}

export function PaymentHistoryPage() {
  const userId = useAuthStore((auth) => auth.user?.id);
  const [filters, setFilters] = useState<PaymentHistoryFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const hasFilters = Object.values(filters).some(Boolean);

  const updateFilters = (next: Partial<PaymentHistoryFilters>) => {
    setFilters((current) => ({ ...current, ...next }));
    setPage(1);
  };

  const history = useQuery({
    queryKey: ["payment-history", userId, page, filters],
    queryFn: ({ signal }) =>
      paymentHistoryApi.list(
        {
          page,
          type: filters.type || undefined,
          status: filters.status || undefined,
          date_from: filters.date_from || undefined,
          date_to: filters.date_to || undefined,
        },
        signal,
      ),
    placeholderData: keepPreviousData,
    meta: { silentError: true },
  });

  const rows = history.data?.data ?? [];
  const pagination = history.data?.pagination;

  return (
    <div className="space-y-6 pb-10">
      <div className="pb-4 border-b border-surface-200">
        <h1 className="text-2xl font-bold tracking-tight text-surface-900 font-serif">{T.TITLE}</h1>
        <p className="text-xs text-surface-500 mt-1">{T.DESCRIPTION}</p>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-surface-200/80 bg-white p-4">
        <SelectCommon
          label={T.FILTER_TYPE}
          wrapperClassName="w-full sm:w-56"
          value={filters.type}
          onChange={(event) => updateFilters({ type: event.target.value })}
          options={TYPE_OPTIONS}
        />
        <SelectCommon
          label={T.FILTER_STATUS}
          wrapperClassName="w-full sm:w-56"
          value={filters.status}
          onChange={(event) => updateFilters({ status: event.target.value })}
          options={STATUS_OPTIONS}
        />
        <div className="w-full sm:w-auto">
          <p className="mb-1.5 text-sm font-medium text-surface-700">{T.FILTER_DATE}</p>
          <DateRangeCommon
            dateFrom={filters.date_from ?? ""}
            dateTo={filters.date_to ?? ""}
            onDateFromChange={(value) => updateFilters({ date_from: value })}
            onDateToChange={(value) => updateFilters({ date_to: value })}
            onClear={() => updateFilters({ date_from: "", date_to: "" })}
          />
        </div>
        {hasFilters && (
          <ButtonCommon
            variant="outline"
            size="sm"
            onClick={() => {
              setFilters(EMPTY_FILTERS);
              setPage(1);
            }}
          >
            {T.FILTER_CLEAR}
          </ButtonCommon>
        )}
      </div>

      {history.isLoading && <LoadingOverlay />}

      {history.isError && (
        <div role="alert" className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
          <p className="text-sm text-rose-700">{T.LOAD_ERROR}</p>
          <ButtonCommon size="sm" onClick={() => void history.refetch()} isLoading={history.isFetching}>
            {T.RETRY}
          </ButtonCommon>
        </div>
      )}

      {history.isSuccess && rows.length === 0 && (
        <EmptyState
          icon={<ReceiptText className="w-6 h-6 text-surface-400" />}
          title={hasFilters ? T.EMPTY_FILTERED_TITLE : T.EMPTY_TITLE}
          description={hasFilters ? undefined : T.EMPTY_DESCRIPTION}
        />
      )}

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-surface-200/80 bg-white shadow-2xs">
          <table className="min-w-full text-sm">
            <thead className="bg-surface-50/70 text-left text-xs font-semibold uppercase tracking-wide text-surface-500">
              <tr>
                <th className="px-4 py-3">{T.COL_DATE}</th>
                <th className="px-4 py-3">{T.COL_TYPE}</th>
                <th className="px-4 py-3">{T.COL_REFERENCE}</th>
                <th className="px-4 py-3">{T.COL_METHOD}</th>
                <th className="px-4 py-3 text-right">{T.COL_AMOUNT}</th>
                <th className="px-4 py-3">{T.COL_STATUS}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-100">
              {rows.map((row) => {
                const isRefund = row.entry === "REFUND";
                return (
                  <tr key={`${row.entry}-${row.id}`} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-surface-600">{formatDateTime(row.date)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-surface-900">{T.TYPES[row.type] ?? row.type_label}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-surface-400" title={T.CODE_PREFIX}>
                        {row.code}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {row.reference_code ? (
                        <>
                          <p className="text-xs text-surface-500">
                            {row.reference_kind === "ORDER" ? T.REFERENCE_ORDER : T.REFERENCE_CONTRACT}
                          </p>
                          <p className="font-mono text-xs font-semibold text-brand">{row.reference_code}</p>
                        </>
                      ) : (
                        <span className="text-surface-400">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-surface-600">
                      {T.METHODS[row.method] ?? (row.method_label || "—")}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${
                        isRefund ? "text-emerald-700" : "text-surface-900"
                      }`}
                    >
                      {isRefund ? "+" : "-"}
                      {formatCurrencyVND(Number(row.amount))}
                    </td>
                    <td className="px-4 py-3">
                      <BadgeCommon variant={STATUS_VARIANT[row.status] ?? "default"} dot>
                        {statusLabel(row)}
                      </BadgeCommon>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pagination && pagination.total_pages > 1 && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-surface-500">
            {T.PAGE_OF(pagination.current_page, pagination.total_pages)}
          </span>
          <div className="flex gap-2">
            <ButtonCommon
              variant="outline"
              size="sm"
              disabled={!pagination.previous}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-4 h-4" />
              {T.PREV_PAGE}
            </ButtonCommon>
            <ButtonCommon
              variant="outline"
              size="sm"
              disabled={!pagination.next}
              onClick={() => setPage((p) => p + 1)}
            >
              {T.NEXT_PAGE}
              <ChevronRight className="w-4 h-4" />
            </ButtonCommon>
          </div>
        </div>
      )}
    </div>
  );
}
