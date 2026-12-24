import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, RotateCcw, Sprout, XCircle } from "lucide-react";
import {
  BadgeCommon,
  ButtonCommon,
  EmptyState,
  LoadingOverlay,
  ModalCommon,
} from "@/components/common";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { useAuthStore } from "@/stores/authStore";
import { formatCurrencyVND, formatDateTime, formatShortOrderCode } from "@/utils";
import { orderApi } from "../api/orderApi";
import { USER_RETURN_STATUS_CONFIG } from "../constants/orders";
import type { UserReturnRequest } from "../types";
import { mediaUrl } from "@/utils/mediaUrl";
import { CancelRefundAccount } from "./CancelRefundAccount";

export function UserReturnList() {
  const queryClient = useQueryClient();
  const userId = useAuthStore((auth) => auth.user?.id);
  const [page, setPage] = useState(1);
  const [cancelTarget, setCancelTarget] = useState<UserReturnRequest | null>(null);

  const returns = useQuery({
    queryKey: ["user-returns", userId, page],
    queryFn: ({ signal }) => orderApi.listReturns(page, signal),
    meta: { silentError: true },
  });

  const cancelReturn = useMutation({
    mutationFn: orderApi.cancelReturn,
    onSettled: () => {
      setCancelTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["user-returns"] });
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
    meta: {
      successMessage: MESSAGES.RETURN_CANCELLED_SUCCESS,
      errorMessage: MESSAGES.RETURN_CANCEL_ERROR,
    },
  });

  return (
    <div className="space-y-4">
      {returns.isLoading && <LoadingOverlay />}

      {returns.isError && (
        <div role="alert" className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
          <p className="text-sm text-rose-700">{LABELS.orders.RETURN_LOAD_ERROR}</p>
          <ButtonCommon size="sm" onClick={() => void returns.refetch()} isLoading={returns.isFetching}>
            {LABELS.orders.RETRY}
          </ButtonCommon>
        </div>
      )}

      {returns.data?.data.length === 0 && (
        <EmptyState
          icon={<RotateCcw className="w-6 h-6 text-surface-400" />}
          title={LABELS.orders.RETURN_EMPTY_TITLE}
          description={LABELS.orders.RETURN_EMPTY_DESC}
        />
      )}

      {returns.data?.data.map((req) => {
        const statusCfg = USER_RETURN_STATUS_CONFIG[req.status];
        return (
          <div
            key={req.id}
            className="rounded-2xl border border-surface-200/80 bg-white shadow-2xs overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-surface-50/70 border-b border-surface-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-xs font-bold text-brand">
                  {req.return_code}
                </span>
                <span
                  className="text-xs text-surface-500 font-mono"
                  title={req.order_code}
                >
                  #{formatShortOrderCode(req.order_code)}
                </span>
              </div>

              <BadgeCommon
                variant={statusCfg.variant}
                size="sm"
                dot
                dotColor={statusCfg.dotColor}
              >
                {statusCfg.label}
              </BadgeCommon>
            </div>

            <div className="p-5 space-y-3">
              <div className="flex items-start gap-3">
                {req.plant_image ? (
                  <img
                    src={mediaUrl(req.plant_image)}
                    alt={req.plant_name || LABELS.orders.TAB_RETURNS}
                    className="w-12 h-12 rounded-xl object-cover border border-surface-200 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl border border-surface-200 bg-surface-50 flex items-center justify-center text-brand shrink-0">
                    <Sprout className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-semibold text-surface-900">
                    {req.request_type === "CANCEL_ORDER" ? (
                      LABELS.orders.CANCEL_REQUEST.WHOLE_ORDER(`#${formatShortOrderCode(req.order_code)}`)
                    ) : (
                      <>
                        {req.plant_name || req.order_code}
                        {req.plant_size ? ` (${LABELS.orders.SIZE_PREFIX(req.plant_size)})` : ""}
                        {` × ${req.quantity}`}
                      </>
                    )}
                  </p>
                  <p className="text-xs text-surface-600">
                    <span className="font-medium">
                      {req.request_type_display || req.request_type}
                    </span>
                    {" · "}
                    <span>{req.reason_display || req.reason}</span>
                  </p>
                  {req.customer_notes && (
                    <p className="text-xs text-surface-500 italic">
                      {req.customer_notes}
                    </p>
                  )}
                </div>
              </div>

              {!["REJECTED", "CANCELLED"].includes(req.status) && Number(req.refund_amount) > 0 && (
                <p className="text-xs text-surface-700">
                  {req.request_type === "CANCEL_ORDER"
                    ? LABELS.orders.CANCEL_REQUEST.REFUND_AMOUNT
                    : LABELS.orders.RETURN_REFUND_ESTIMATE_LABEL}:{" "}
                  <span className="font-bold text-brand">
                    {formatCurrencyVND(Number(req.refund_amount))}
                  </span>
                </p>
              )}

              {req.refund && (
                <p className="text-xs text-surface-600">
                  {req.refund.status === "COMPLETED" && req.refund.processed_at ? (
                    <>
                      {LABELS.refunds.DONE(req.refund.method_display, formatDateTime(req.refund.processed_at))}
                      {req.refund.receipt_image && (
                        <>
                          {" · "}
                          <a href={mediaUrl(req.refund.receipt_image)} target="_blank" rel="noreferrer" className="underline">
                            {LABELS.refunds.RECEIPT_LINK}
                          </a>
                        </>
                      )}
                    </>
                  ) : (
                    req.refund.status_display
                  )}
                </p>
              )}
              <CancelRefundAccount requestId={req.id} refund={req.refund} />

              {req.proof_images && req.proof_images.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {req.proof_images.map((img, idx) => (
                    <img
                      key={`${img}-${idx}`}
                      src={mediaUrl(img)}
                      alt={`${LABELS.orders.RETURN_PROOF_LABEL} ${idx + 1}`}
                      className="w-14 h-14 rounded-lg object-cover border border-surface-200"
                    />
                  ))}
                </div>
              )}

              {req.admin_notes && (
                <div className="rounded-xl bg-surface-50 border border-surface-200/80 p-3 text-xs">
                  <p className="font-semibold text-surface-800 mb-0.5">
                    {LABELS.orders.RETURN_ADMIN_NOTE_LABEL}:
                  </p>
                  <p className="text-surface-600">{req.admin_notes}</p>
                </div>
              )}

              {req.status === "PENDING" && (
                <div className="flex justify-end pt-2 border-t border-surface-100">
                  <ButtonCommon
                    size="sm"
                    variant="outline"
                    className="text-rose-600 border-rose-200 hover:bg-rose-50"
                    onClick={() => setCancelTarget(req)}
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    {LABELS.orders.ACTION_CANCEL_RETURN}
                  </ButtonCommon>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Simple Pagination */}
      {returns.data &&
        (returns.data.pagination.previous || returns.data.pagination.next) && (
          <div className="flex items-center justify-end gap-2 pt-2">
            <ButtonCommon
              variant="outline"
              size="sm"
              disabled={!returns.data.pagination.previous}
              aria-label={LABELS.orders.PREV_PAGE}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="w-4 h-4" />
              {LABELS.orders.PREV_PAGE}
            </ButtonCommon>
            <ButtonCommon
              variant="outline"
              size="sm"
              disabled={!returns.data.pagination.next}
              aria-label={LABELS.orders.NEXT_PAGE}
              onClick={() => setPage((p) => p + 1)}
            >
              {LABELS.orders.NEXT_PAGE}
              <ChevronRight className="w-4 h-4" />
            </ButtonCommon>
          </div>
        )}

      {/* Cancel Pending Return Modal */}
      <ModalCommon
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={LABELS.orders.RETURN_CANCEL_MODAL_TITLE}
        className="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-surface-600">
            {cancelTarget
              ? LABELS.orders.RETURN_CANCEL_MODAL_DESC(cancelTarget.return_code)
              : ""}
          </p>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-surface-100">
            <ButtonCommon
              variant="outline"
              size="sm"
              onClick={() => setCancelTarget(null)}
              disabled={cancelReturn.isPending}
            >
              {LABELS.orders.CANCEL_DISMISS}
            </ButtonCommon>
            <ButtonCommon
              variant="primary"
              size="sm"
              className="bg-rose-600 hover:bg-rose-700"
              isLoading={cancelReturn.isPending}
              onClick={() => {
                if (cancelTarget) {
                  cancelReturn.mutate(cancelTarget.id);
                }
              }}
            >
              {LABELS.orders.ACTION_CANCEL_RETURN}
            </ButtonCommon>
          </div>
        </div>
      </ModalCommon>
    </div>
  );
}
