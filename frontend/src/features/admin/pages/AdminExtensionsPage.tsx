import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { formatCurrencyVND, formatDateOnly } from "@/utils";
import { adminExtensionsApi } from "../api/adminExtensionsApi";
import { LoadState } from "../components/contracts/LoadState";
import type { ExtensionStatus, RentalExtension } from "../types/extension";

const T = LABELS.adminExtensions;
const QUERY_KEY = ["admin-extensions"];
function nextDate(value: string) {
  const date = new Date(value + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}
const STATUS_VARIANT: Record<ExtensionStatus, BadgeVariant> = {
  PENDING: "warning",
  APPROVED: "info",
  PAID: "success",
  REJECTED: "error",
  EXPIRED: "default",
};

export function AdminExtensionsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("PENDING");
  const [rejecting, setRejecting] = useState<RentalExtension | null>(null);
  const [reason, setReason] = useState("");
  const extensions = useQuery({ queryKey: [...QUERY_KEY, tab], queryFn: () => adminExtensionsApi.list(tab) });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: QUERY_KEY });

  const approve = useMutation({
    mutationFn: adminExtensionsApi.approve,
    onSuccess: refresh,
    meta: { successMessage: MESSAGES.EXTENSION_APPROVED },
  });
  const reject = useMutation({
    mutationFn: adminExtensionsApi.reject,
    onSuccess: () => {
      setRejecting(null);
      refresh();
    },
    meta: { successMessage: MESSAGES.EXTENSION_REJECTED },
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

      {extensions.isError || extensions.isLoading ? (
        <LoadState isError={extensions.isError} onRetry={() => void extensions.refetch()} />
      ) : extensions.data?.length === 0 ? (
        <p className="rounded-xl border border-surface-200 bg-white p-12 text-center text-sm text-surface-500">{T.EMPTY}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {extensions.data?.map((extension) => (
            <article key={extension.id} className="space-y-2 rounded-xl border border-surface-200 bg-white p-4 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-surface-900">{extension.contract_code}</p>
                  <p className="text-xs text-surface-500">
                    {extension.customer_name} · {extension.customer_phone}
                  </p>
                </div>
                <BadgeCommon variant={STATUS_VARIANT[extension.status]} size="sm">
                  {extension.status_display}
                </BadgeCommon>
              </div>
              <p className="text-surface-700">
                {LABELS.rentals.EXTEND_PERIOD(
                  formatDateOnly(extension.start_date ?? nextDate(extension.previous_end_date)),
                  formatDateOnly(extension.new_end_date),
                )}
              </p>
              <p className="text-surface-700">
                {T.AMOUNT}: <span className="font-semibold">{formatCurrencyVND(Number(extension.amount))}</span>
              </p>
              {extension.customer_note ? <p className="text-surface-500">{T.NOTE(extension.customer_note)}</p> : null}
              {extension.reject_reason ? <p className="text-rose-700">{T.REJECTED(extension.reject_reason)}</p> : null}
              {extension.status === "PENDING" ? (
                <div className="flex justify-end gap-2">
                  <ButtonCommon
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setReason("");
                      setRejecting(extension);
                    }}
                  >
                    {T.REJECT}
                  </ButtonCommon>
                  <ButtonCommon
                    size="sm"
                    isLoading={approve.isPending && approve.variables === extension.id}
                    onClick={() => approve.mutate(extension.id)}
                  >
                    {T.APPROVE}
                  </ButtonCommon>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}

      <ModalCommon open={Boolean(rejecting)} onClose={() => setRejecting(null)} title={T.REJECT_TITLE}>
        <div className="space-y-3">
          <p className="text-sm text-surface-500">{T.REJECT_HELP}</p>
          <TextareaCommon label={T.REJECT_REASON} value={reason} onChange={(event) => setReason(event.target.value)} rows={3} />
          <div className="flex justify-end">
            <ButtonCommon
              variant="danger"
              disabled={!reason.trim()}
              isLoading={reject.isPending}
              onClick={() => rejecting && reject.mutate({ id: rejecting.id, reason: reason.trim() })}
            >
              {T.REJECT}
            </ButtonCommon>
          </div>
        </div>
      </ModalCommon>
    </div>
  );
}
