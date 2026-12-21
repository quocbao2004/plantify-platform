import { useDeferredValue, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { BadgeCommon, ButtonCommon, TextFieldCommon, type BadgeVariant } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { formatCurrencyVND, formatDateTime } from "@/utils";
import { adminBuyoutsApi } from "../api/adminBuyoutsApi";
import { LoadState } from "../components/contracts/LoadState";
import type { RentalBuyout } from "../types/buyout";

const T = LABELS.adminBuyouts;
const STATUS_VARIANT: Record<RentalBuyout["status"], BadgeVariant> = {
  PENDING_PAYMENT: "warning",
  COMPLETED: "success",
  CANCELLED: "default",
};

export function AdminBuyoutsPage() {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const term = useDeferredValue(search.trim());

  const buyouts = useQuery({
    queryKey: ["admin-buyouts", status, term, page],
    queryFn: ({ signal }) =>
      adminBuyoutsApi.list({ page, status: status || undefined, search: term || undefined }, signal),
    placeholderData: keepPreviousData,
  });
  const rows = buyouts.data?.data ?? [];
  const pagination = buyouts.data?.pagination;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold tracking-tight text-surface-900">{T.TITLE}</h1>
        <p className="mt-1 text-sm text-surface-500">{T.DESCRIPTION}</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {T.TABS.map((item) => (
            <ButtonCommon
              key={item.value || "ALL"}
              size="sm"
              variant={status === item.value ? "primary" : "outline"}
              onClick={() => {
                setStatus(item.value);
                setPage(1);
              }}
            >
              {item.label}
            </ButtonCommon>
          ))}
        </div>
        <div className="w-full sm:w-80">
          <TextFieldCommon
            label={T.SEARCH}
            hideLabel
            placeholder={T.SEARCH}
            rightElement={<Search className="h-4 w-4" />}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {buyouts.isError || buyouts.isLoading ? (
        <LoadState isError={buyouts.isError} onRetry={() => void buyouts.refetch()} />
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-surface-200 bg-white p-12 text-center text-sm text-surface-500">{T.EMPTY}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-surface-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-surface-50 text-left text-xs font-semibold uppercase tracking-wide text-surface-500">
              <tr>
                <th className="px-4 py-3">{T.COL_CODE}</th>
                <th className="px-4 py-3">{T.COL_CUSTOMER}</th>
                <th className="px-4 py-3">{T.COL_PLANTS}</th>
                <th className="px-4 py-3">{T.COL_PAYMENT}</th>
                <th className="px-4 py-3 text-right">{T.COL_AMOUNT}</th>
                <th className="px-4 py-3">{T.COL_STATUS}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-100">
              {rows.map((buyout) => (
                <tr key={buyout.id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs font-semibold text-surface-900">{buyout.buyout_code}</p>
                    <p className="mt-0.5 text-xs text-surface-500">{T.CONTRACT(buyout.contract_code)}</p>
                    <p className="text-xs text-surface-400">{formatDateTime(buyout.created_at)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-surface-900">{buyout.customer_name}</p>
                    <p className="text-xs text-surface-500">{buyout.customer_phone}</p>
                    <p className="text-xs text-surface-400">{buyout.customer_email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <ul className="space-y-1">
                      {buyout.items.map((item) => (
                        <li key={item.asset} className="text-xs text-surface-700">
                          <span className="font-mono text-surface-500">{item.asset_code}</span> · {item.plant_name}
                          {item.size ? ` (${item.size})` : ""} ·{" "}
                          <span className="font-medium">{formatCurrencyVND(Number(item.price))}</span>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-surface-600">
                    {T.PAYMENT_CHOICES[buyout.payment_choice] ?? buyout.payment_choice_display}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-surface-900">
                    {formatCurrencyVND(Number(buyout.amount))}
                  </td>
                  <td className="px-4 py-3">
                    <BadgeCommon variant={STATUS_VARIANT[buyout.status]} size="sm">
                      {T.STATUSES[buyout.status] ?? buyout.status_display}
                    </BadgeCommon>
                    {buyout.completed_at ? (
                      <p className="mt-1 text-xs text-surface-400">{formatDateTime(buyout.completed_at)}</p>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination && pagination.total_pages > 1 ? (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-surface-500">{T.PAGE_OF(pagination.current_page, pagination.total_pages)}</span>
          <div className="flex gap-2">
            <ButtonCommon
              variant="outline"
              size="sm"
              disabled={!pagination.previous}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              {T.PREV_PAGE}
            </ButtonCommon>
            <ButtonCommon variant="outline" size="sm" disabled={!pagination.next} onClick={() => setPage((p) => p + 1)}>
              {T.NEXT_PAGE}
              <ChevronRight className="h-4 w-4" />
            </ButtonCommon>
          </div>
        </div>
      ) : null}
    </div>
  );
}
