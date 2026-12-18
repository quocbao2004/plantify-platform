import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, FileText, PenLine, Sprout, Truck, XCircle } from "lucide-react";
import {
  BadgeCommon,
  ButtonCommon,
  EmptyState,
  LinkCommon,
  LoadingOverlay,
  ModalCommon,
} from "@/components/common";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { useAuthStore } from "@/stores/authStore";
import { formatCurrencyVND, formatDateOnly, formatDateTime } from "@/utils";
import { rentalsApi } from "../api/rentalsApi";
import { RENTAL_STATUS_CONFIG } from "../constants";
import type { CustomerRentalOrder } from "../types";
import { signingTimeLeft } from "../utils/signingDeadline";
import { ContractFrame } from "./ContractFrame";
import { ContractSigningPanel } from "./ContractSigningPanel";
import { FirstPaymentPanel } from "./FirstPaymentPanel";
import { CarePanel } from "./CarePanel";
import { ExtensionPanel } from "./ExtensionPanel";
import { InvoicePanel } from "./InvoicePanel";
import { BuyoutPanel } from "./BuyoutPanel";
import { ClosingPanel } from "./ClosingPanel";
import { HandoverPanel } from "./HandoverPanel";

const T = LABELS.rentals;

/** Khớp với máy chủ: hủy được cho tới khi hợp đồng được xác nhận ký. */
const canCancel = (order: CustomerRentalOrder) =>
  (order.status === "PENDING" || order.status === "APPROVED") &&
  (!order.contract || order.contract.status === "DRAFT");

/** Thời gian còn lại để ký, `undefined` khi đơn không chờ khách ký. */
const signingTimeLeftFor = ({ status, contract }: CustomerRentalOrder) =>
  status === "APPROVED" && contract?.status === "DRAFT" && contract.sign_deadline
    ? signingTimeLeft(contract.sign_deadline)
    : undefined;

const isConfirmingPayment = (order: CustomerRentalOrder) =>
  order.status === "CONTRACT_SIGNED" && order.first_payment?.status === "PENDING" && order.first_payment.in_progress;

export function UserRentalList() {
  const queryClient = useQueryClient();
  const userId = useAuthStore((auth) => auth.user?.id);
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<CustomerRentalOrder | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CustomerRentalOrder | null>(null);
  // Vừa quay về từ VNPay: hỏi lại cho tới khi VNPay báo kết quả.
  const returnedFromVnpay = Boolean(useSearchParams()[0].get("rental_payment"));

  const rentals = useQuery({
    queryKey: ["user-rentals", userId, page],
    queryFn: ({ signal }) => rentalsApi.list(page, signal),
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

  return (
    <div className="space-y-4">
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

      {rentals.data?.data.map((order) => {
        const status = RENTAL_STATUS_CONFIG[order.status];
        const timeLeft = signingTimeLeftFor(order);
        return (
          <article
            key={order.id}
            className="overflow-hidden rounded-2xl border border-surface-200/80 bg-white shadow-2xs"
          >
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-100 bg-surface-50/70 px-5 py-3.5">
              <span className="font-mono text-xs font-bold text-brand">{order.order_code}</span>
              <BadgeCommon variant={status.variant} size="sm" dot dotColor={status.dotColor}>
                {status.label}
              </BadgeCommon>
            </header>

            <div className="space-y-4 p-5">
              {order.status === "CANCELLED" && order.cancel_reason && (
                <p className="rounded-xl border border-surface-200 bg-surface-50 p-3 text-xs text-surface-600">
                  {T.CANCEL_REASON(order.cancel_reason)}
                </p>
              )}

              {timeLeft && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  {T.SIGN_WAITING(timeLeft)}
                </p>
              )}

              {order.refund && (
                <section
                  aria-label={T.REFUND_TITLE}
                  className="space-y-1 rounded-xl border border-sky-200 bg-sky-50/60 p-4 text-sm text-sky-900"
                >
                  <p className="font-medium">{T.REFUND_AMOUNT(formatCurrencyVND(Number(order.refund.amount)))}</p>
                  <p className="text-xs">
                    {order.refund.status === "COMPLETED" && order.refund.processed_at
                      ? T.REFUND_DONE(formatDateTime(order.refund.processed_at))
                      : T.REFUND_PENDING}
                  </p>
                </section>
              )}

              {order.status === "PREPARED" && order.failed_deliveries > 0 && !order.delivery && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  {T.DELIVERY_FAILED(order.failed_deliveries, order.last_failure_reason)}
                </p>
              )}

              {order.handover && <HandoverPanel order={order} handover={order.handover} />}

              {order.contract?.invoices?.length ? <InvoicePanel contract={order.contract} /> : null}

              {order.status === "ACTIVE" && order.contract?.status === "ACTIVE" ? (
                <>
                  <ExtensionPanel contractId={order.contract.id} />
                  {order.contract.terminated_for_debt_at ? null : <BuyoutPanel contractId={order.contract.id} />}
                  <CarePanel contractId={order.contract.id} />
                </>
              ) : null}

              {order.contract && ["SETTLING", "COMPLETED"].includes(order.contract.status) ? (
                <ClosingPanel contractId={order.contract.id} />
              ) : null}

              {["HANDOVER", "ACTIVE", "COMPLETED"].includes(order.status) ? null : order.delivery ? (
                <section className="space-y-1 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-sm text-indigo-900">
                  <p className="flex items-center gap-2 font-medium">
                    <Truck className="h-4 w-4" aria-hidden="true" />
                    {T.DELIVERY_BOOKED(formatDateOnly(order.delivery.scheduled_date), order.delivery.slot_display)}
                  </p>
                  {order.delivery.staff_name ? (
                    <p className="text-xs">{T.DELIVERY_STAFF(order.delivery.staff_name, order.delivery.staff_phone)}</p>
                  ) : null}
                  {Number(order.delivery.fee) > 0 ? (
                    <p className="text-xs font-medium">{T.REDELIVERY_FEE(formatCurrencyVND(Number(order.delivery.fee)))}</p>
                  ) : null}
                  <p className="text-xs text-indigo-700">{T.DELIVERY_CODE(order.delivery.ship_code)}</p>
                </section>
              ) : (
                order.first_payment && <FirstPaymentPanel order={order} payment={order.first_payment} />
              )}

              <ul className="divide-y divide-surface-100">
                {order.details.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="flex min-w-0 items-center gap-3">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt=""
                          className="h-12 w-12 shrink-0 rounded-xl border border-surface-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-surface-200 bg-surface-50 text-brand">
                          <Sprout className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-surface-900">{item.plant_name}</p>
                        <p className="text-xs text-surface-500">
                          {item.plant_size ? `${LABELS.orders.SIZE_PREFIX(item.plant_size)} · ` : ""}×{" "}
                          {item.quantity}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-surface-900">
                      {T.PER_MONTH(formatCurrencyVND(Number(item.rental_price) * item.quantity))}
                    </span>
                  </li>
                ))}
              </ul>

              <dl className="grid gap-x-6 gap-y-1.5 border-t border-surface-100 pt-3 text-xs text-surface-600 sm:grid-cols-2">
                {[
                  [T.PERIOD, `${formatDateOnly(order.start_date)} - ${formatDateOnly(order.end_date)}`],
                  // Đã gia hạn thì ghi rõ tiền thuê từng kỳ thay cho một dòng tổng.
                  ...(order.terms?.length
                    ? order.terms.map((term) => [
                        term.months ? T.TERM_EXTENSION(term.months) : T.TERM_FIRST,
                        T.TERM_VALUE(
                          formatCurrencyVND(Number(term.amount)),
                          formatDateOnly(term.start_date),
                          formatDateOnly(term.end_date),
                        ),
                      ])
                    : [[T.TOTAL, formatCurrencyVND(Number(order.total_rental_amount))]]),
                  [T.PAYMENT_PLAN, order.payment_plan_display],
                  [T.DEPOSIT, formatCurrencyVND(Number(order.deposit_amount))],
                  [T.DELIVERY_ADDRESS, order.delivery_address],
                  [T.CONTRACT_CODE, order.contract?.contract_code ?? ""],
                ]
                  .filter(([, value]) => value)
                  .map(([label, value]) => (
                    <div key={label} className="flex gap-1.5">
                      <dt className="shrink-0">{label}:</dt>
                      <dd className="font-medium text-surface-900">{value}</dd>
                    </div>
                  ))}
              </dl>

              {(order.contract || canCancel(order)) && (
                <div className="flex flex-wrap justify-end gap-2 border-t border-surface-100 pt-3">
                  {canCancel(order) && (
                    <ButtonCommon
                      size="sm"
                      variant="outline"
                      className="border-rose-200 text-rose-600 hover:bg-rose-50"
                      onClick={() => setCancelTarget(order)}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {T.CANCEL}
                    </ButtonCommon>
                  )}
                  {order.contract && (
                    <ButtonCommon
                      size="sm"
                      variant={timeLeft ? "primary" : "outline"}
                      onClick={() => setViewing(order)}
                    >
                      {timeLeft ? (
                        <PenLine className="h-3.5 w-3.5" />
                      ) : (
                        <FileText className="h-3.5 w-3.5" />
                      )}
                      {timeLeft ? T.SIGN : T.VIEW_CONTRACT}
                    </ButtonCommon>
                  )}
                </div>
              )}
            </div>
          </article>
        );
      })}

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
