import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Clock } from "lucide-react";
import { BadgeCommon, ButtonCommon, LinkCommon, LoadingOverlay } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { cn, formatCurrencyVND, formatDateOnly, formatDateTime } from "@/utils";
import { adminInboxApi, type AdminInboxItem } from "../api/adminInboxApi";

const T = LABELS.adminInbox;
const GROUPS = ["RENT", "CARE", "BILLING", "CLOSING"] as const;
type Filter = (typeof GROUPS)[number] | "ALL";

/** Việc "từ khi" (khách khiếu nại, báo hư) hay "hạn" (ngày giao, hạn hóa đơn): chọn chữ cho đúng nghĩa. */
const SINCE_KINDS = new Set(["CARE_DISPUTED", "ASSESS_DAMAGE", "COMPENSATION_COMPLAINT", "RETURN_DISPUTED"]);

function whenText(item: AdminInboxItem) {
  if (!item.deadline) return null;
  const value = item.deadline.length <= 10 ? formatDateOnly(item.deadline) : formatDateTime(item.deadline);
  return SINCE_KINDS.has(item.kind) ? T.SINCE(value) : T.DEADLINE(value);
}

/** Đơn thuê mở thẳng chi tiết; việc khác mở trang xử lý của nó. */
const linkOf = (item: AdminInboxItem) => (item.order_id ? `${item.link}?open=${item.order_id}` : item.link);

export function AdminInboxPage() {
  const [filter, setFilter] = useState<Filter>("ALL");
  const inbox = useQuery({
    queryKey: ["admin-inbox"],
    queryFn: adminInboxApi.get,
    refetchInterval: 60_000,
    meta: { silentError: true },
  });
  const items = (inbox.data?.items ?? []).filter((item) => filter === "ALL" || item.group === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold tracking-tight text-surface-900">{T.TITLE}</h1>
          <p className="mt-1 max-w-3xl text-sm text-surface-500">{T.DESCRIPTION}</p>
        </div>
        {inbox.data ? (
          <p className="text-sm font-medium text-surface-700">{T.SUMMARY(inbox.data.total, inbox.data.urgent)}</p>
        ) : null}
      </div>

      <div role="tablist" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-surface-100/80 p-1">
        {(["ALL", ...GROUPS] as Filter[]).map((key) => {
          const count = key === "ALL" ? inbox.data?.total : inbox.data?.counts[key];
          return (
            <ButtonCommon
              key={key}
              role="tab"
              aria-selected={filter === key}
              variant="unstyled"
              size="unstyled"
              onClick={() => setFilter(key)}
              className={cn(
                "whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs",
                filter === key ? "bg-white font-semibold text-surface-900 shadow-xs" : "font-medium text-surface-600",
              )}
            >
              {key === "ALL" ? T.ALL : T.GROUPS[key]}
              {count ? <span className="ml-1.5 text-surface-400">{count}</span> : null}
            </ButtonCommon>
          );
        })}
      </div>

      {inbox.isLoading ? <LoadingOverlay /> : null}
      {inbox.isError ? (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {T.LOAD_ERROR}
          <ButtonCommon size="sm" onClick={() => void inbox.refetch()}>{LABELS.orders.RETRY}</ButtonCommon>
        </div>
      ) : null}
      {inbox.data && items.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {T.EMPTY}
        </p>
      ) : null}

      <ul className="space-y-2" data-testid="admin-inbox">
        {items.map((item) => {
          const text = T.KINDS[item.kind] ?? { title: item.kind, action: LABELS.rentalNextStep.HANDLE };
          const when = whenText(item);
          return (
            <li
              key={`${item.kind}-${item.code}-${item.deadline ?? ""}`}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-xl border bg-white p-4 sm:flex-nowrap",
                item.urgent ? "border-amber-200" : "border-surface-200",
              )}
            >
              <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-surface-900">{text.title}</p>
                  {item.urgent ? (
                    <BadgeCommon variant="warning" size="sm" dot>
                      {T.URGENT}
                    </BadgeCommon>
                  ) : null}
                  <span className="text-xs text-surface-400">{T.GROUPS[item.group]}</span>
                </div>
                <p className="mt-0.5 text-xs text-surface-500">
                  <span className="font-mono">{item.code}</span>
                  {item.subject ? ` · ${item.subject}` : ""}
                </p>
                {when ? (
                  <p className={cn("mt-1 inline-flex items-center gap-1 text-xs", item.urgent ? "font-medium text-amber-700" : "text-surface-500")}>
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {when}
                  </p>
                ) : null}
              </div>
              {item.amount ? (
                <p className="ml-auto shrink-0 font-semibold text-surface-900 sm:ml-0">{formatCurrencyVND(Number(item.amount))}</p>
              ) : null}
              <LinkCommon to={linkOf(item)} variant={item.urgent ? "primary" : "outline"} size="sm" className="shrink-0">
                {text.action}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </LinkCommon>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
