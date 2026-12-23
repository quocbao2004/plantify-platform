import { NextStepHint } from "../components/RentalNextStep";
import { rentalNextStep } from "../utils/rentalNextStep";
import { nowDate } from "@/utils/clock";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TableCommon, type TableColumn } from "@/components/common/TableCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import { RENTAL_STATUS_CONFIG, rentalStatusOf } from "@/features/rentals/constants";
import { RentalPaymentStatus } from "../components/RentalPaymentStatus";
import type { RentalOrderStatus } from "@/features/rentals/types";
import { formatCurrencyVND, formatDateOnly } from "@/utils";
import { AdminRentalDetailModal } from "../components/AdminRentalDetailModal";
import { LoadState } from "../components/contracts/LoadState";
import { useAdminRentals } from "../hooks/useAdminRentals";
import type { AdminRentalOrder } from "../types";

const T = LABELS.adminRentals;
const PAGE_SIZE = 20;

/** Đã qua ngày kết thúc mà cây chưa được thu hồi. */
export function isOverdueRental(row: Pick<AdminRentalOrder, "status" | "end_date">, today = nowDate()) {
  if (row.status !== "ACTIVE" || !row.end_date) return false;
  const todayKey = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
  return row.end_date.slice(0, 10) < todayKey;
}

const STATUS_OPTIONS = [
  { value: "", label: LABELS.contracts.FILTER_ALL },
  ...Object.entries(RENTAL_STATUS_CONFIG).map(([value, { label }]) => ({ value, label })),
];

export function AdminRentalsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  // Từ trang Việc cần xử lý: ?open=<id> mở thẳng chi tiết đơn.
  const [searchParams, setSearchParams] = useSearchParams();
  const [viewingId, setViewing] = useState<string | undefined>(() => searchParams.get("open") ?? undefined);
  const setViewingId = (id: string | undefined) => {
    setViewing(id);
    if (!id && searchParams.has("open")) setSearchParams({}, { replace: true });
  };

  const { data, isLoading, isError, refetch } = useAdminRentals({
    search: search.trim() || undefined,
    status: (status || undefined) as RentalOrderStatus | undefined,
    page,
  });
  const total = data?.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const columns: TableColumn<AdminRentalOrder>[] = [
    {
      key: "code",
      header: T.COL_CODE,
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-surface-900">{row.order_code}</p>
          <p className="text-xs text-surface-500">{T.SENT_ON(formatDateOnly(row.created_at))}</p>
        </div>
      ),
    },
    {
      key: "customer",
      header: LABELS.contracts.COL_CUSTOMER,
      render: (row) => (
        <div>
          <p className="text-sm font-medium text-surface-900">
            {row.lessee_info.name || row.recipient_name}
          </p>
          <p className="text-xs text-surface-500">{row.recipient_phone}</p>
        </div>
      ),
    },
    {
      key: "plants",
      header: T.COL_PLANTS,
      render: (row) => (
        <ul className="text-xs text-surface-700">
          {row.details.map((line) => (
            <li key={line.id}>
              {line.plant_name} × {line.quantity}
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: "period",
      header: LABELS.contracts.COL_PERIOD,
      render: (row) => (
        <span className="whitespace-nowrap text-xs">
          {formatDateOnly(row.start_date)} - {formatDateOnly(row.end_date)}
        </span>
      ),
    },
    {
      key: "value",
      header: T.COL_VALUE,
      render: (row) => (
        <div className="whitespace-nowrap">
          <p className="text-sm font-medium text-surface-900">
            {formatCurrencyVND(Number(row.total_rental_amount))}
          </p>
          <p className="text-xs text-surface-500">
            {LABELS.contracts.DEPOSIT_VALUE(formatCurrencyVND(Number(row.deposit_amount)))}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: LABELS.contracts.COL_STATUS,
      render: (row) => {
        const config = rentalStatusOf(row);
        return (
          <div className="flex flex-col items-start gap-1">
            <BadgeCommon variant={config.variant} dot dotColor={config.dotColor}>
              {config.label}
            </BadgeCommon>
            {row.status === "PENDING" && row.needs_survey ? (
              <span className="text-xs text-amber-700">{T.NEEDS_SURVEY}</span>
            ) : null}
            <RentalPaymentStatus order={row} />
            {isOverdueRental(row) ? (
              <span className="text-xs font-medium text-red-600">{T.OVERDUE_RECALL}</span>
            ) : <NextStepHint order={row} />}
          </div>
        );
      },
    },
    {
      key: "actions",
      header: LABELS.contracts.COL_ACTIONS,
      align: "right",
      render: (row) => {
        const mine = rentalNextStep(row).actor === "admin";
        return (
          <ButtonCommon
            variant={mine ? "secondary" : "outline"}
            size="sm"
            className="whitespace-nowrap"
            onClick={() => setViewingId(row.id)}
          >
            {mine ? LABELS.rentalNextStep.HANDLE : LABELS.contracts.VIEW}
          </ButtonCommon>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold tracking-tight text-surface-900">{T.TITLE}</h1>
        <p className="mt-1 text-sm text-surface-500">{T.DESCRIPTION}</p>
      </div>

      <div className="grid gap-3 rounded-xl border border-surface-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_220px]">
        <TextFieldCommon
          type="search"
          label={T.SEARCH}
          placeholder={T.SEARCH_PLACEHOLDER}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <SelectCommon
          label={LABELS.contracts.FILTER_STATUS}
          options={STATUS_OPTIONS}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        />
      </div>

      {isError ? (
        <LoadState isError onRetry={() => void refetch()} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-surface-200 bg-white">
          <div className="flex items-center justify-between border-b border-surface-100 px-4 py-3 text-xs text-surface-600">
            <span className="font-semibold">{T.COUNT(total)}</span>
            {pageCount > 1 ? (
              <span className="flex items-center gap-2">
                <ButtonCommon
                  variant="outline"
                  size="sm"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  {LABELS.contracts.PREVIOUS}
                </ButtonCommon>
                {LABELS.contracts.PAGE(page, pageCount)}
                <ButtonCommon
                  variant="outline"
                  size="sm"
                  disabled={page >= pageCount}
                  onClick={() => setPage(page + 1)}
                >
                  {LABELS.contracts.NEXT}
                </ButtonCommon>
              </span>
            ) : null}
          </div>
          <TableCommon
            columns={columns}
            data={data?.results ?? []}
            rowKey="id"
            isLoading={isLoading}
            emptyTitle={T.EMPTY_TITLE}
            emptyDescription={T.EMPTY_DESCRIPTION}
          />
        </div>
      )}

      {viewingId ? (
        <AdminRentalDetailModal orderId={viewingId} onClose={() => setViewingId(undefined)} />
      ) : null}
    </div>
  );
}
