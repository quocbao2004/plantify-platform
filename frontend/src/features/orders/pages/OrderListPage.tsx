import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  ClipboardList,
  RotateCcw,
  Sprout,
  Truck,
  XCircle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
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
import { notify } from "@/services/notifications";
import { useAuthStore } from "@/stores/authStore";
import { formatCurrencyVND, formatShortOrderCode } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { orderApi } from "../api/orderApi";
import { UserReturnRequestModal } from "../components/UserReturnRequestModal";
import {
  USER_ORDER_PAYMENT_METHOD,
  USER_ORDER_PAYMENT_STATUS,
  USER_ORDER_STATUS_CONFIG,
  USER_ORDER_TAB_KEYS,
  USER_ORDER_TABS,
  USER_RETURN_STATUS_CONFIG,
  type UserOrderTabKey,
} from "../constants/orders";
import type { CreateReturnRequestPayload, Order, UserReturnRequest } from "../types";

export function OrderListPage() {
  const queryClient = useQueryClient();
  const { state } = useLocation();
  const [params] = useSearchParams();
  const paymentRef = params.get("payment_ref") || undefined;
  const invalidReturn = params.get("payment_error") === "invalid";
  const userId = useAuthStore((auth) => auth.user?.id);

  const [activeTab, setActiveTab] = useState<UserOrderTabKey>(USER_ORDER_TAB_KEYS.ALL);
  const [page, setPage] = useState(1);
  const [cancelTargetOrder, setCancelTargetOrder] = useState<Order | null>(null);
  const [returnTargetOrder, setReturnTargetOrder] = useState<Order | null>(null);
  const [cancelReturnTarget, setCancelReturnTarget] = useState<UserReturnRequest | null>(null);

  const isReturnsTab = activeTab === USER_ORDER_TAB_KEYS.RETURNS;
  const orderStatusParam =
    activeTab !== USER_ORDER_TAB_KEYS.ALL && !isReturnsTab ? activeTab : undefined;

  const orders = useQuery({
    queryKey: ["orders", userId, page, paymentRef, orderStatusParam],
    queryFn: ({ signal }) =>
      orderApi.list(
        { page, status: orderStatusParam, payment_ref: paymentRef },
        signal
      ),
    enabled: !isReturnsTab,
    refetchInterval: (query) => {
      const payment = query.state.data?.data[0]?.payment;
      return paymentRef && payment?.status === "PENDING" && !payment.expired
        ? 5000
        : false;
    },
    meta: { silentError: true },
  });

  const returnsQuery = useQuery({
    queryKey: ["user-returns", userId],
    queryFn: ({ signal }) => orderApi.listReturns(signal),
    enabled: isReturnsTab,
    meta: { silentError: true },
  });

  const resumePayment = useMutation({
    mutationFn: orderApi.resumeVnpay,
    onSuccess: (url) => window.location.assign(url),
    onError: () => {
      void orders.refetch();
    },
    meta: { silentError: true },
  });

  const cancelOrderMutation = useMutation({
    mutationFn: (orderId: string) => orderApi.cancelOrder(orderId),
    onSuccess: () => {
      notify.success(MESSAGES.ORDER_CANCELLED_SUCCESS);
      setCancelTargetOrder(null);
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (err) => {
      notify.error(getApiErrorMessage(err, MESSAGES.ORDER_CANCEL_ERROR));
    },
  });

  const createReturnMutation = useMutation({
    mutationFn: (payload: CreateReturnRequestPayload) =>
      orderApi.createReturn(payload),
    onSuccess: () => {
      notify.success(MESSAGES.RETURN_CREATED_SUCCESS);
      setReturnTargetOrder(null);
      void queryClient.invalidateQueries({ queryKey: ["user-returns"] });
      setActiveTab(USER_ORDER_TAB_KEYS.RETURNS);
    },
    onError: (err) => {
      notify.error(getApiErrorMessage(err, MESSAGES.RETURN_CREATE_ERROR));
    },
  });

  const cancelReturnMutation = useMutation({
    mutationFn: (returnId: string) => orderApi.cancelReturn(returnId),
    onSuccess: () => {
      notify.success(MESSAGES.RETURN_CANCELLED_SUCCESS);
      setCancelReturnTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["user-returns"] });
    },
    onError: (err) => {
      notify.error(getApiErrorMessage(err, MESSAGES.RETURN_CANCEL_ERROR));
    },
  });

  const handleTabChange = (key: UserOrderTabKey) => {
    setActiveTab(key);
    setPage(1);
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="pb-4 border-b border-surface-200">
        <h1 className="text-2xl font-bold tracking-tight text-surface-900 font-serif">
          {LABELS.orders.TITLE}
        </h1>
        <p className="text-xs text-surface-500 mt-1">
          {LABELS.orders.DESCRIPTION}
        </p>
        {paymentRef && (
          <LinkCommon to="/orders" className="mt-2 inline-block text-sm underline">
            {LABELS.orders.VIEW_ALL_ORDERS}
          </LinkCommon>
        )}
      </div>

      {invalidReturn && (
        <p role="alert" className="rounded-lg bg-rose-50 p-3.5 text-sm text-rose-700">
          {LABELS.orders.VNPAY_INVALID_RETURN}
        </p>
      )}
      {resumePayment.error && (
        <p role="alert" className="rounded-lg bg-rose-50 p-3.5 text-sm text-rose-700">
          {getApiErrorMessage(resumePayment.error)}
        </p>
      )}
      {typeof state?.orderCode === "string" && (
        <p
          role="status"
          className="break-words rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
        >
          {LABELS.orders.ORDER_SUCCESS_PREFIX} <strong>{state.orderCode}</strong>
        </p>
      )}

      {/* Navigation Tabs */}
      {!paymentRef && (
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-100/80 overflow-x-auto max-w-full">
          {USER_ORDER_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <ButtonCommon
                key={tab.key}
                type="button"
                variant="unstyled"
                size="unstyled"
                onClick={() => handleTabChange(tab.key)}
                className={`px-3.5 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap ${
                  isActive
                    ? "bg-white text-surface-900 font-semibold shadow-xs"
                    : "text-surface-600 font-medium hover:text-surface-900"
                }`}
              >
                {tab.label}
              </ButtonCommon>
            );
          })}
        </div>
      )}

      {/* Tab 1: Purchase Orders */}
      {!isReturnsTab && (
        <div className="space-y-4">
          {orders.isLoading && <LoadingOverlay />}

          {orders.isError && (
            <div role="alert" className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
              <p className="text-sm text-rose-700">{LABELS.orders.LOAD_ERROR}</p>
              <ButtonCommon
                size="sm"
                onClick={() => void orders.refetch()}
                isLoading={orders.isFetching}
              >
                {LABELS.orders.RETRY}
              </ButtonCommon>
            </div>
          )}

          {orders.data?.data.length === 0 && paymentRef && (
            <p role="status" className="text-sm text-surface-600">
              {LABELS.orders.VNPAY_NOT_FOUND}
            </p>
          )}

          {orders.data?.data.length === 0 && !paymentRef && (
            <EmptyState
              icon={<ClipboardList className="w-6 h-6 text-surface-400" />}
              title={LABELS.orders.EMPTY_TITLE}
              description={LABELS.orders.EMPTY_DESCRIPTION}
              action={
                <LinkCommon to="/catalog" variant="primary" size="sm">
                  {LABELS.orders.SHOP_NOW}
                  <ArrowRight className="w-3.5 h-3.5" />
                </LinkCommon>
              }
            />
          )}

          {orders.data?.data.map((order) => {
            const statusCfg = USER_ORDER_STATUS_CONFIG[order.status];
            const isPaid =
              order.payment?.status === USER_ORDER_PAYMENT_STATUS.SUCCESS;
            const isVnpay =
              order.payment?.method === USER_ORDER_PAYMENT_METHOD.VNPAY;
            const canCancel =
              order.status === USER_ORDER_TAB_KEYS.PENDING && !isVnpay;
            const canReturn = order.status === USER_ORDER_TAB_KEYS.COMPLETED;

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-surface-200/80 bg-white shadow-2xs overflow-hidden"
              >
                {/* Card Header */}
                <div className="px-5 py-3.5 bg-surface-50/70 border-b border-surface-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className="font-mono text-xs font-bold text-brand"
                      title={order.order_code}
                    >
                      #{formatShortOrderCode(order.order_code)}
                    </span>
                    {order.created_at && (
                      <span className="text-xs text-surface-400">
                        {new Intl.DateTimeFormat("vi-VN", {
                          dateStyle: "short",
                          timeStyle: "short",
                        }).format(new Date(order.created_at))}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <BadgeCommon
                      variant={isPaid ? "success" : "neutral"}
                      size="sm"
                    >
                      {isPaid
                        ? LABELS.orders.PAYMENT_PAID
                        : isVnpay
                        ? USER_ORDER_PAYMENT_METHOD.VNPAY
                        : LABELS.orders.PAYMENT_COD}
                    </BadgeCommon>
                    <BadgeCommon
                      variant={statusCfg.variant}
                      size="sm"
                      dot
                      dotColor={statusCfg.dotColor}
                    >
                      {statusCfg.label}
                    </BadgeCommon>
                  </div>
                </div>

                {/* Items List */}
                <div className="p-5 space-y-4">
                  <ul className="divide-y divide-surface-100">
                    {order.details.map((item) => {
                      const size =
                        item.plant_size || item.plant_detail_info?.size || "";
                      return (
                        <li
                          key={item.id}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {item.primary_image ? (
                              <img
                                src={item.primary_image}
                                alt={item.plant_name}
                                className="w-12 h-12 rounded-xl object-cover border border-surface-200 shrink-0 bg-surface-50"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-xl border border-surface-200 bg-surface-50 flex items-center justify-center text-brand shrink-0">
                                <Sprout className="w-5 h-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-surface-900 truncate">
                                {item.plant_name}
                              </p>
                              <p className="text-xs text-surface-500">
                                {size ? `${LABELS.orders.SIZE_PREFIX(size)} · ` : ""}
                                × {item.quantity}
                              </p>
                            </div>
                          </div>
                          <span className="text-sm font-semibold text-surface-900 shrink-0">
                            {formatCurrencyVND(Number(item.total_price))}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Delivery Info & Totals */}
                  <div className="pt-3 border-t border-surface-100 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-surface-600">
                    <div className="space-y-1">
                      <p className="font-medium text-surface-800">
                        {LABELS.orders.RECIPIENT_LABEL}: {order.recipient_name} ·{" "}
                        <span className="font-mono">{order.recipient_phone}</span>
                      </p>
                      <p className="break-words">{order.shipping_address}</p>
                      {order.shipper_name && (
                        <p className="inline-flex items-center gap-1.5 text-indigo-700 font-medium pt-0.5">
                          <Truck className="w-3.5 h-3.5" />
                          {LABELS.orders.SHIPPER_LABEL}: {order.shipper_name}
                          {order.shipper_phone ? ` (${order.shipper_phone})` : ""}
                        </p>
                      )}
                      {order.notes && (
                        <p className="italic text-surface-500">
                          {LABELS.orders.NOTES_LABEL}: {order.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col md:items-end justify-between gap-2">
                      <div className="space-y-1 md:text-right">
                        <p>
                          {LABELS.checkout.SHIPPING}:{" "}
                          <span className="font-medium text-surface-800">
                            {formatCurrencyVND(Number(order.shipping_fee))}
                          </span>
                        </p>
                        <p className="text-sm font-bold text-surface-900">
                          {LABELS.checkout.TOTAL}:{" "}
                          <span className="text-brand">
                            {formatCurrencyVND(Number(order.total_amount))}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* VNPay Status Banner */}
                  {isVnpay && order.payment && (
                    <div className="pt-3 border-t border-surface-100 text-xs text-surface-600 space-y-2">
                      {order.payment.status === USER_ORDER_PAYMENT_STATUS.SUCCESS && (
                        <p role="status" className="text-emerald-700 font-medium">
                          {LABELS.orders.PAYMENT_VNPAY_SUCCESS}
                        </p>
                      )}
                      {order.payment.status === USER_ORDER_PAYMENT_STATUS.PENDING && (
                        <p role="status" className="text-amber-700 font-medium">
                          {order.payment.expired
                            ? LABELS.orders.PAYMENT_VNPAY_EXPIRED
                            : LABELS.orders.PAYMENT_VNPAY_PENDING}
                        </p>
                      )}
                      {(order.payment.status === USER_ORDER_PAYMENT_STATUS.CANCELLED ||
                        order.payment.status === USER_ORDER_PAYMENT_STATUS.FAILED) && (
                        <p role="status" className="text-rose-700 font-medium">
                          {LABELS.orders.PAYMENT_VNPAY_FAILED}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Footer Actions */}
                  {(order.payment?.can_resume || canCancel || canReturn) && (
                    <div className="pt-3 border-t border-surface-100 flex flex-wrap items-center justify-end gap-2">
                      {order.payment?.can_resume && (
                        <ButtonCommon
                          size="sm"
                          variant="primary"
                          disabled={resumePayment.isPending}
                          onClick={() => resumePayment.mutate(order.id)}
                        >
                          {LABELS.orders.RESUME_VNPAY}
                        </ButtonCommon>
                      )}

                      {canCancel && (
                        <ButtonCommon
                          size="sm"
                          variant="outline"
                          className="text-rose-600 border-rose-200 hover:bg-rose-50"
                          onClick={() => setCancelTargetOrder(order)}
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          {LABELS.orders.ACTION_CANCEL_ORDER}
                        </ButtonCommon>
                      )}

                      {canReturn && order.details.length > 0 && (
                        <ButtonCommon
                          size="sm"
                          variant="outline"
                          onClick={() => setReturnTargetOrder(order)}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          {LABELS.orders.ACTION_REQUEST_RETURN}
                        </ButtonCommon>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Simple Pagination */}
          {orders.data &&
            (orders.data.pagination.previous || orders.data.pagination.next) && (
              <div className="flex items-center justify-end gap-2 pt-2">
                <ButtonCommon
                  variant="outline"
                  size="sm"
                  disabled={!orders.data.pagination.previous}
                  aria-label={LABELS.orders.PREV_PAGE}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="w-4 h-4" />
                  {LABELS.orders.PREV_PAGE}
                </ButtonCommon>
                <ButtonCommon
                  variant="outline"
                  size="sm"
                  disabled={!orders.data.pagination.next}
                  aria-label={LABELS.orders.NEXT_PAGE}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {LABELS.orders.NEXT_PAGE}
                  <ChevronRight className="w-4 h-4" />
                </ButtonCommon>
              </div>
            )}
        </div>
      )}

      {/* Tab 2: Return / Exchange Requests */}
      {isReturnsTab && (
        <div className="space-y-4">
          {returnsQuery.isLoading && <LoadingOverlay />}

          {!returnsQuery.isLoading &&
            (returnsQuery.data?.length ?? 0) === 0 && (
              <EmptyState
                icon={<RotateCcw className="w-6 h-6 text-surface-400" />}
                title={LABELS.orders.RETURN_EMPTY_TITLE}
                description={LABELS.orders.RETURN_EMPTY_DESC}
              />
            )}

          {returnsQuery.data?.map((req) => {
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
                        src={req.plant_image}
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
                        {req.plant_name || req.order_code}
                        {req.plant_size ? ` (${LABELS.orders.SIZE_PREFIX(req.plant_size)})` : ""}
                        {` × ${req.quantity}`}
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

                  {req.request_type === "REFUND" && Number(req.refund_amount) > 0 && (
                    <p className="text-xs text-surface-700">
                      {LABELS.orders.RETURN_REFUND_ESTIMATE_LABEL}:{" "}
                      <span className="font-bold text-brand">
                        {formatCurrencyVND(Number(req.refund_amount))}
                      </span>
                    </p>
                  )}

                  {req.proof_images && req.proof_images.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {req.proof_images.map((img, idx) => (
                        <img
                          key={`${img}-${idx}`}
                          src={img}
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
                        onClick={() => setCancelReturnTarget(req)}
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
        </div>
      )}

      {/* Cancel Pending Order Modal */}
      <ModalCommon
        open={Boolean(cancelTargetOrder)}
        onClose={() => setCancelTargetOrder(null)}
        title={LABELS.orders.CANCEL_MODAL_TITLE}
        className="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-surface-600">
            {cancelTargetOrder
              ? LABELS.orders.CANCEL_MODAL_DESC(cancelTargetOrder.order_code)
              : ""}
          </p>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-surface-100">
            <ButtonCommon
              variant="outline"
              size="sm"
              onClick={() => setCancelTargetOrder(null)}
              disabled={cancelOrderMutation.isPending}
            >
              {LABELS.orders.CANCEL_DISMISS}
            </ButtonCommon>
            <ButtonCommon
              variant="primary"
              size="sm"
              className="bg-rose-600 hover:bg-rose-700"
              isLoading={cancelOrderMutation.isPending}
              onClick={() => {
                if (cancelTargetOrder) {
                  cancelOrderMutation.mutate(cancelTargetOrder.id);
                }
              }}
            >
              {LABELS.orders.CANCEL_CONFIRM}
            </ButtonCommon>
          </div>
        </div>
      </ModalCommon>

      {/* Cancel Pending Return Modal */}
      <ModalCommon
        open={Boolean(cancelReturnTarget)}
        onClose={() => setCancelReturnTarget(null)}
        title={LABELS.orders.RETURN_CANCEL_MODAL_TITLE}
        className="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-surface-600">
            {cancelReturnTarget
              ? LABELS.orders.RETURN_CANCEL_MODAL_DESC(cancelReturnTarget.return_code)
              : ""}
          </p>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-surface-100">
            <ButtonCommon
              variant="outline"
              size="sm"
              onClick={() => setCancelReturnTarget(null)}
              disabled={cancelReturnMutation.isPending}
            >
              {LABELS.orders.CANCEL_DISMISS}
            </ButtonCommon>
            <ButtonCommon
              variant="primary"
              size="sm"
              className="bg-rose-600 hover:bg-rose-700"
              isLoading={cancelReturnMutation.isPending}
              onClick={() => {
                if (cancelReturnTarget) {
                  cancelReturnMutation.mutate(cancelReturnTarget.id);
                }
              }}
            >
              {LABELS.orders.ACTION_CANCEL_RETURN}
            </ButtonCommon>
          </div>
        </div>
      </ModalCommon>

      {/* Create Return Request Modal */}
      <UserReturnRequestModal
        order={returnTargetOrder}
        open={Boolean(returnTargetOrder)}
        isSubmitting={createReturnMutation.isPending}
        onClose={() => setReturnTargetOrder(null)}
        onSubmit={(payload) => createReturnMutation.mutate(payload)}
      />
    </div>
  );
}
