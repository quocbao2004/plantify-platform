import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Sprout } from "lucide-react";
import {
  ButtonCommon,
  EmptyState,
  LinkCommon,
  LoadingOverlay,
  ModalCommon,
} from "@/components/common";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { useAuthStore } from "@/stores/authStore";
import { rentalsApi } from "../api/rentalsApi";
import type { CustomerRentalOrder } from "../types";
import { ContractFrame } from "./ContractFrame";
import { ContractSigningPanel } from "./ContractSigningPanel";
import { RentalCard, signingTimeLeftFor } from "./RentalCard";

const T = LABELS.rentals;

const isConfirmingPayment = (order: CustomerRentalOrder) =>
  order.status === "CONTRACT_SIGNED" && order.first_payment?.status === "PENDING" && order.first_payment.in_progress;

interface UserRentalListProps {
  /** Chỉ lấy đơn thuê ở trạng thái này, ví dụ COMPLETED cho tab "Hoàn thành". */
  status?: string;
  /** Ẩn cả danh sách khi không có đơn nào, thay vì hiện ô trống. */
  hideWhenEmpty?: boolean;
  title?: string;
}

export function UserRentalList({ status, hideWhenEmpty = false, title }: UserRentalListProps = {}) {
  const queryClient = useQueryClient();
  const userId = useAuthStore((auth) => auth.user?.id);
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<CustomerRentalOrder | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CustomerRentalOrder | null>(null);
  // Vừa quay về từ VNPay: hỏi lại cho tới khi VNPay báo kết quả.
  const returnedFromVnpay = Boolean(useSearchParams()[0].get("rental_payment"));

  const rentals = useQuery({
    queryKey: ["user-rentals", userId, page, status],
    queryFn: ({ signal }) => rentalsApi.list(page, signal, status),
    refetchInterval: (query) =>
      returnedFromVnpay && query.state.data?.data.some(isConfirmingPayment) ? 5000 : false,
    meta: { silentError: true },
  });
  const confirming = returnedFromVnpay && rentals.data?.data.some(isConfirmingPayment);
  const contractId = viewing?.contract?.id;
  const contractDocument = useQuery({
    queryKey: ["user-rental-contract", contractId],
    queryFn: () => rentalsApi.getDocument(contractId ?? ""),
    enabled: Boolean(contractId),
    gcTime: 0,
    meta: { silentError: true },
  });

  const refreshRentals = () =>
    void queryClient.invalidateQueries({ queryKey: ["user-rentals"] });

  const cancel = useMutation({
    mutationFn: rentalsApi.cancel,
    onSettled: () => {
      setCancelTarget(null);
      refreshRentals();
    },
    meta: { successMessage: MESSAGES.RENTAL_CANCELLED, errorMessage: MESSAGES.RENTAL_CANCEL_ERROR },
  });

  const closeSigned = () => {
    setViewing(null);
    refreshRentals();
  };
  const reloadContract = () => {
    void contractDocument.refetch();
    refreshRentals();
  };

  if (hideWhenEmpty && rentals.data?.data.length === 0) return null;

  return (
    <div className="space-y-4">
      {title && rentals.data && (
        <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide text-surface-500">{title}</h2>
      )}
      {rentals.isLoading && <LoadingOverlay />}

      {rentals.isError && (
        <div role="alert" className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
          <p className="text-sm text-rose-700">{T.LOAD_ERROR}</p>
          <ButtonCommon size="sm" onClick={() => void rentals.refetch()} isLoading={rentals.isFetching}>
            {LABELS.orders.RETRY}
          </ButtonCommon>
        </div>
      )}

      {confirming && (
        <p role="status" className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800">
          {T.PAY_CHECKING}
        </p>
      )}

      {rentals.data?.data.length === 0 && (
        <EmptyState
          icon={<Sprout className="h-6 w-6 text-surface-400" />}
          title={T.EMPTY_TITLE}
          description={T.EMPTY_DESCRIPTION}
          action={
            <LinkCommon to="/catalog" variant="primary" size="sm">
              {T.CTA}
            </LinkCommon>
          }
        />
      )}

      {rentals.data?.data.map((order) => (
        <RentalCard
          key={order.id}
          order={order}
          onCancel={() => setCancelTarget(order)}
          onViewContract={() => setViewing(order)}
        />
      ))}

      {rentals.data && (rentals.data.pagination.previous || rentals.data.pagination.next) && (
        <div className="flex items-center justify-end gap-2 pt-2">
          <ButtonCommon
            variant="outline"
            size="sm"
            disabled={!rentals.data.pagination.previous}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
            {LABELS.orders.PREV_PAGE}
          </ButtonCommon>
          <ButtonCommon
            variant="outline"
            size="sm"
            disabled={!rentals.data.pagination.next}
            onClick={() => setPage((current) => current + 1)}
          >
            {LABELS.orders.NEXT_PAGE}
            <ChevronRight className="h-4 w-4" />
          </ButtonCommon>
        </div>
      )}

      <ModalCommon
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={T.CONTRACT_TITLE}
        className="contract-preview-dialog"
      >
        {contractDocument.data ? (
          <>
            <ContractFrame contractDocument={contractDocument.data} />
            {viewing?.contract && signingTimeLeftFor(viewing) ? (
              <ContractSigningPanel
                contractId={viewing.contract.id}
                version={contractDocument.data.version}
                onSigned={closeSigned}
                onOutdated={reloadContract}
              />
            ) : null}
          </>
        ) : (
          <div className="space-y-3 py-16 text-center text-sm text-surface-500">
            <p role="status">
              {contractDocument.isError ? LABELS.contracts.LOAD_ERROR : LABELS.common.LOADING_DATA}
            </p>
            {contractDocument.isError && (
              <ButtonCommon
                variant="outline"
                size="sm"
                isLoading={contractDocument.isFetching}
                onClick={() => void contractDocument.refetch()}
              >
                {LABELS.orders.RETRY}
              </ButtonCommon>
            )}
          </div>
        )}
      </ModalCommon>

      <ModalCommon
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={T.CANCEL_TITLE}
        className="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-surface-600">
            {cancelTarget ? T.CANCEL_TEXT(cancelTarget.order_code) : ""}
          </p>
          <div className="flex justify-end gap-2 border-t border-surface-100 pt-2">
            <ButtonCommon variant="outline" size="sm" onClick={() => setCancelTarget(null)}>
              {LABELS.orders.CANCEL_DISMISS}
            </ButtonCommon>
            <ButtonCommon
              variant="danger"
              size="sm"
              isLoading={cancel.isPending}
              onClick={() => cancelTarget && cancel.mutate({ id: cancelTarget.id })}
            >
              {T.CANCEL_CONFIRM}
            </ButtonCommon>
          </div>
        </div>
      </ModalCommon>
    </div>
  );
}
