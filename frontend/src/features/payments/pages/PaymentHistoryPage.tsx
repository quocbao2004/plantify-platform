import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, ReceiptText } from "lucide-react";
import {
  BadgeCommon,
  ButtonCommon,
  DateRangeCommon,
  EmptyState,
  LoadingOverlay,
  ModalCommon,
  SelectCommon,
  type BadgeVariant,
} from "@/components/common";
import { LABELS } from "@/constants/labels";
import { useAuthStore } from "@/stores/authStore";
import { exportCsv, formatCurrencyVND, formatDateTime } from "@/utils";
import { PageHeading, StatTile, TodoItem, money } from "@/features/account/components/AccountParts";
import { useAccountOverview } from "@/features/account/hooks/useAccount";
import {
  paymentHistoryApi,
  type PaymentHistoryEntry,
  type PaymentHistoryFilters,
} from "../api/paymentHistoryApi";

const T = LABELS.paymentHistory;
const A = LABELS.account.TRANSACTIONS;

/** Khoản hẹn trả tiền mặt khi nhận cây: chưa trừ tiền nên không hiện dấu trừ. */
const isCodPending = (row: PaymentHistoryEntry) =>
  row.entry === "PAYMENT" && row.method === "CASH" && row.status === "PENDING";
const signed = (row: PaymentHistoryEntry) =>
  `${row.entry === "REFUND" ? "+" : isCodPending(row) ? "" : "-"}${formatCurrencyVND(Number(row.amount))}`;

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
  const [viewing, setViewing] = useState<PaymentHistoryEntry | null>(null);
  const [exporting, setExporting] = useState(false);
  const overview = useAccountOverview();
  const summary = overview.data?.summary;
  const upcoming = overview.data?.todos.filter((todo) => todo.amount && todo.kind.startsWith("PAY_")) ?? [];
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

  /** Xuất mọi dòng khớp bộ lọc (đi qua từng trang), không chỉ trang đang xem. */
  const exportAll = async () => {
    setExporting(true);
    try {
      const all: PaymentHistoryEntry[] = [];
      for (let next = 1; ; next += 1) {
        const result = await paymentHistoryApi.list({
          page: next,
          type: filters.type || undefined,
          status: filters.status || undefined,
          date_from: filters.date_from || undefined,
          date_to: filters.date_to || undefined,
        });
        all.push(...result.data);
        if (!result.pagination.next) break;
      }
      exportCsv(
        `${A.CSV_FILE}.csv`,
        [A.FIELDS.DATE, A.FIELDS.CODE, A.FIELDS.TYPE, A.FIELDS.REFERENCE, A.FIELDS.METHOD, A.FIELDS.AMOUNT, A.FIELDS.STATUS],
        all.map((row) => [
          formatDateTime(row.date),
          row.code,
          T.TYPES[row.type] ?? row.type_label,
          row.reference_code,
          T.METHODS[row.method] ?? row.method_label,
          signed(row),
          statusLabel(row),
        ]),
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeading
        title={A.TITLE}
        description={A.DESCRIPTION}
        action={
          <ButtonCommon variant="outline" size="sm" isLoading={exporting} disabled={!rows.length} onClick={() => void exportAll()}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {A.EXPORT}
          </ButtonCommon>
        }
      />

      {summary ? (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label={A.TILES.SPENT} value={money(summary.spent_this_year)} />
          <StatTile label={A.TILES.DEPOSIT} value={money(summary.deposit_held)} />
          <StatTile label={A.TILES.REFUNDED} value={money(summary.refunded_total)} />
          <StatTile label={A.TILES.DUE} value={money(summary.amount_due)} />
        </section>
      ) : null}

      {overview.data ? (
        <section aria-label={A.UPCOMING} className="space-y-2">
          <h2 className="text-base font-semibold text-surface-900">{A.UPCOMING}</h2>
          {upcoming.length ? (
            <ul className="space-y-2">
              {upcoming.map((todo) => (
                <TodoItem key={`${todo.kind}-${todo.target_id ?? todo.order_id}`} todo={todo} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-surface-500">{A.UPCOMING_EMPTY}</p>
          )}
        </section>
      ) : null}

      <h2 className="text-base font-semibold text-surface-900">{A.HISTORY}</h2>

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
                  <tr
                    key={`${row.entry}-${row.id}`}
                    className="cursor-pointer align-top hover:bg-surface-50"
                    onClick={() => setViewing(row)}
                  >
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
                      {signed(row)}
                      {isCodPending(row) ? (
                        <span className="block text-[11px] font-normal text-surface-500">{A.COD_PENDING}</span>
                      ) : null}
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

      <ModalCommon open={Boolean(viewing)} onClose={() => setViewing(null)} title={A.DETAIL_TITLE} className="max-w-md">
        {viewing ? (
          <dl className="space-y-2.5 text-sm" data-testid="transaction-detail">
            {(
              [
                [A.FIELDS.AMOUNT, signed(viewing)],
                [A.FIELDS.TYPE, T.TYPES[viewing.type] ?? viewing.type_label],
                [A.FIELDS.STATUS, statusLabel(viewing)],
                [A.FIELDS.METHOD, T.METHODS[viewing.method] ?? viewing.method_label],
                [A.FIELDS.DATE, formatDateTime(viewing.date)],
                [A.FIELDS.CODE, viewing.code],
                [
                  A.FIELDS.REFERENCE,
                  viewing.reference_code
                    ? `${viewing.reference_kind === "ORDER" ? T.REFERENCE_ORDER : T.REFERENCE_CONTRACT} ${viewing.reference_code}`
                    : "",
                ],
                [A.FIELDS.NOTE, isCodPending(viewing) ? A.COD_PENDING : viewing.note],
              ] as const
            )
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 border-b border-surface-100 pb-2">
                  <dt className="text-surface-500">{label}</dt>
                  <dd className="text-right font-medium text-surface-900 break-all">{value}</dd>
                </div>
              ))}
          </dl>
        ) : null}
      </ModalCommon>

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
