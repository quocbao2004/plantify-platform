import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { ButtonCommon, LinkCommon, LoadingOverlay } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { rentalsApi } from "@/features/rentals/api/rentalsApi";
import type { CustomerRentalOrder } from "@/features/rentals/types";
import { useAuthStore } from "@/stores/authStore";
import { cn } from "@/utils";
import { PageHeading, RentalRow } from "../components/AccountParts";
import { RENTAL_FILTERS, type RentalFilter } from "../utils/customerNextStep";

const T = LABELS.account;

const isConfirmingPayment = (order: CustomerRentalOrder) =>
  order.status === "CONTRACT_SIGNED" && order.first_payment?.status === "PENDING" && order.first_payment.in_progress;
const FILTERS = Object.keys(RENTAL_FILTERS) as RentalFilter[];

export function MyRentalsPage() {
  const userId = useAuthStore((auth) => auth.user?.id);
  const [params, setParams] = useSearchParams();
  const filter = (FILTERS.includes(params.get("filter") as RentalFilter) ? params.get("filter") : "ALL") as RentalFilter;
  const [page, setPage] = useState(1);
  const status = RENTAL_FILTERS[filter] || undefined;
  // Vừa quay về từ VNPay: hỏi lại cho tới khi VNPay báo kết quả.
  const returnedFromVnpay = Boolean(params.get("rental_payment"));
  const rentals = useQuery({
    queryKey: ["user-rentals", userId, page, status],
    queryFn: ({ signal }) => rentalsApi.list(page, signal, status),
    refetchInterval: (query) =>
      returnedFromVnpay && query.state.data?.data.some(isConfirmingPayment) ? 5000 : false,
    meta: { silentError: true },
  });
  const confirming = returnedFromVnpay && rentals.data?.data.some(isConfirmingPayment);

  const choose = (next: RentalFilter) => {
    setPage(1);
    setParams(next === "ALL" ? {} : { filter: next }, { replace: true });
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title={T.RENTALS.TITLE}
        description={T.RENTALS.DESCRIPTION}
        action={
          <LinkCommon to="/rentals/new" variant="primary" size="sm">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {T.RENTALS.NEW}
          </LinkCommon>
        }
      />
      <div role="tablist" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-surface-100/80 p-1">
        {FILTERS.map((key) => (
          <ButtonCommon
            key={key}
            role="tab"
            aria-selected={filter === key}
            variant="unstyled"
            size="unstyled"
            onClick={() => choose(key)}
            className={cn(
              "whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs",
              filter === key ? "bg-white font-semibold text-surface-900 shadow-xs" : "font-medium text-surface-600",
            )}
          >
            {T.RENTALS.FILTERS[key]}
          </ButtonCommon>
        ))}
      </div>

      {confirming ? (
        <p role="status" className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800">
          {LABELS.rentals.PAY_CHECKING}
        </p>
      ) : null}
      {rentals.isLoading ? <LoadingOverlay /> : null}
      {rentals.isError ? <p role="alert" className="text-sm text-rose-700">{T.LOAD_ERROR}</p> : null}
      {rentals.data?.data.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-surface-300 p-6 text-center text-sm text-surface-500">
          {T.RENTALS.EMPTY}
        </p>
      ) : null}
      <ul className="space-y-3">
        {rentals.data?.data.map((order) => <RentalRow key={order.id} order={order} />)}
      </ul>
      {rentals.data && (rentals.data.pagination.previous || rentals.data.pagination.next) ? (
        <div className="flex justify-end gap-2">
          <ButtonCommon variant="outline" size="sm" disabled={!rentals.data.pagination.previous} onClick={() => setPage(page - 1)}>
            <ChevronLeft className="h-4 w-4" />
            {LABELS.orders.PREV_PAGE}
          </ButtonCommon>
          <ButtonCommon variant="outline" size="sm" disabled={!rentals.data.pagination.next} onClick={() => setPage(page + 1)}>
            {LABELS.orders.NEXT_PAGE}
            <ChevronRight className="h-4 w-4" />
          </ButtonCommon>
        </div>
      ) : null}
    </div>
  );
}
