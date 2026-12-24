import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Banknote,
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
import { PREPARING_STATUSES } from "@/constants/orderStatus";
import { useAuthStore } from "@/stores/authStore";
import { formatCurrencyVND, formatShortOrderCode } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { DeliveryActions } from "@/components/common/DeliveryActions";
import { orderApi } from "../api/orderApi";
import { CancelRequestModal } from "../components/CancelRequestModal";
import { CancelRequestNote } from "../components/CancelRequestNote";
import { OrderDeliveryHistory } from "../components/OrderDeliveryHistory";
import { UserReturnList } from "../components/UserReturnList";
import { UserReturnRequestModal } from "../components/UserReturnRequestModal";
import {
  USER_ORDER_PAYMENT_METHOD,
  USER_ORDER_PAYMENT_STATUS,
  USER_ORDER_STATUS_CONFIG,
  USER_ORDER_TAB_KEYS,
  USER_ORDER_TABS,
  type UserOrderTabKey,
} from "../constants/orders";
import type { Order } from "../types";
import { mediaUrl } from "@/utils/mediaUrl";

export function OrderListPage() {
  const queryClient = useQueryClient();
  const { state } = useLocation();
  const [params] = useSearchParams();
  const paymentRef = params.get("payment_ref") || undefined;
  const invalidReturn = params.get("payment_error") === "invalid";
  const userId = useAuthStore((auth) => auth.user?.id);

  const [activeTab, setActiveTab] = useState<UserOrderTabKey>(
    USER_ORDER_TAB_KEYS.ALL,
  );
  const [page, setPage] = useState(1);
  const [cancelTargetOrder, setCancelTargetOrder] = useState<Order | null>(null);
  const [switchCodOrder, setSwitchCodOrder] = useState<Order | null>(null);
  const [cancelRequestOrder, setCancelRequestOrder] = useState<Order | null>(null);
  const [returnTargetOrder, setReturnTargetOrder] = useState<Order | null>(null);

  const isReturnsTab = activeTab === USER_ORDER_TAB_KEYS.RETURNS;
  const showsOrders = !isReturnsTab;
  const orderStatusParam =
    activeTab === USER_ORDER_TAB_KEYS.ALL || !showsOrders
      ? undefined
      : activeTab === USER_ORDER_TAB_KEYS.PROCESSING
        ? PREPARING_STATUSES
        : activeTab;

  const orders = useQuery({
    queryKey: ["orders", userId, page, paymentRef, orderStatusParam],
    queryFn: ({ signal }) =>
      orderApi.list(
        { page, status: orderStatusParam, payment_ref: paymentRef },
        signal
      ),
    enabled: showsOrders,
    refetchInterval: (query) => {
      const payment = query.state.data?.data[0]?.payment;
      return paymentRef && payment?.status === "PENDING" && !payment.expired
        ? 5000
        : false;
    },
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

  const switchToCodMutation = useMutation({
    mutationFn: orderApi.switchToCod,
    onSuccess: () => {
      setSwitchCodOrder(null);
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
    meta: {
      successMessage: MESSAGES.ORDER_SWITCH_COD_SUCCESS,
      errorMessage: MESSAGES.ORDER_SWITCH_COD_ERROR,
    },
  });

  const cancelOrderMutation = useMutation({
    mutationFn: orderApi.cancelOrder,
    onSuccess: () => {
      // Đơn vừa hủy rời khỏi tab "Chờ xử lý", trang cuối có thể không còn đơn nào.
      if (orderStatusParam && orders.data?.data.length === 1) {
        setPage((current) => Math.max(1, current - 1));
      }
    },
    onSettled: () => {
      setCancelTargetOrder(null);
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
    meta: {
      successMessage: MESSAGES.ORDER_CANCELLED_SUCCESS,
      errorMessage: MESSAGES.ORDER_CANCEL_ERROR,
    },
  });

  const createReturn = useMutation({
    mutationFn: orderApi.createReturn,
    onSuccess: () => {
      setReturnTargetOrder(null);
      void queryClient.invalidateQueries({ queryKey: ["user-returns"] });
      setActiveTab(USER_ORDER_TAB_KEYS.RETURNS);
    },
    meta: {
      successMessage: MESSAGES.RETURN_CREATED_SUCCESS,
      errorMessage: MESSAGES.RETURN_CREATE_ERROR,
    },
  });

  const requestCancel = useMutation({
    mutationFn: orderApi.createReturn,
    onSettled: () => {
      setCancelRequestOrder(null);
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void queryClient.invalidateQueries({ queryKey: ["user-returns"] });
    },
    meta: {
      successMessage: MESSAGES.CANCEL_REQUEST_SENT,
      errorMessage: MESSAGES.CANCEL_REQUEST_ERROR,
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
          <LinkCommon to="/account/orders" className="mt-2 inline-block text-sm underline">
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

      {isReturnsTab ? (
        <UserReturnList />
      ) : (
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
              title={orderStatusParam ? LABELS.orders.EMPTY_TAB_TITLE : LABELS.orders.EMPTY_TITLE}
              description={orderStatusParam ? undefined : LABELS.orders.EMPTY_DESCRIPTION}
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
              order.status === USER_ORDER_TAB_KEYS.PENDING &&
              order.payment?.method === USER_ORDER_PAYMENT_METHOD.CASH;
            const canReturn =
              order.status === USER_ORDER_TAB_KEYS.COMPLETED && order.details.length > 0;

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
                                src={mediaUrl(item.primary_image)}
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

                  <CancelRequestNote order={order} />
                  <OrderDeliveryHistory order={order} />
                  {!!order.delivery_history?.length && (
                    <DeliveryActions orderId={order.id} kind="purchase"
                      canConfirm={order.status === "DELIVERING" && order.delivery_history.some(
                        (shipment) => shipment.ship_type === "PURCHASE" && shipment.status === "DELIVERED_PENDING_CONFIRM",
                      )} />
                  )}

                  {/* Delivery Info & Totals */}
                  <div className="pt-3 border-t border-surface-100 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-surface-600">
                    <div className="space-y-1">
                      <p className="font-medium text-surface-800">
                        {LABELS.orders.RECIPIENT_LABEL}: {order.recipient_name} ·{" "}
                        <span className="font-mono">{order.recipient_phone}</span>
                      </p>
                      <p className="break-words">{order.shipping_address}</p>
                      {order.shipper_name ? (
                        <p className="inline-flex items-center gap-1.5 text-indigo-700 font-medium pt-0.5">
                          <Truck className="w-3.5 h-3.5" />
                          {LABELS.orders.SHIPPER_LABEL}: {order.shipper_name}
                          {order.shipper_phone ? ` (${order.shipper_phone})` : ""}
                        </p>
                      ) : order.status === "DELIVERING" ? (
                        <p className="inline-flex items-center gap-1.5 text-surface-500 pt-0.5">
                          <Truck className="w-3.5 h-3.5" />
                          {LABELS.orders.SHIPPER_PENDING}
                        </p>
                      ) : null}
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

                  {/* VNPay Status Banner: đã trả xong thì nhãn "Đã thanh toán" là đủ */}
                  {isVnpay && !isPaid && order.payment && (
                    <div className="pt-3 border-t border-surface-100 text-xs text-surface-600 space-y-2">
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
                  {(order.payment?.can_resume || order.payment?.can_switch_to_cod || canCancel || order.can_request_cancel || canReturn) && (
                    <div className="pt-3 border-t border-surface-100 flex flex-wrap items-center justify-end gap-2">
                      {order.payment?.can_switch_to_cod && (
                        <ButtonCommon
                          size="sm"
                          variant="outline"
                          disabled={switchToCodMutation.isPending}
                          onClick={() => setSwitchCodOrder(order)}
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          {LABELS.orders.SWITCH_COD_ACTION}
                        </ButtonCommon>
                      )}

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

                      {order.can_request_cancel && (
                        <ButtonCommon
                          size="sm"
                          variant="outline"
                          className="text-rose-600 border-rose-200 hover:bg-rose-50"
                          onClick={() => setCancelRequestOrder(order)}
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          {LABELS.orders.CANCEL_REQUEST.ACTION}
                        </ButtonCommon>
                      )}

                      {canReturn && (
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

      <ModalCommon
        open={Boolean(switchCodOrder)}
        onClose={() => {
          if (!switchToCodMutation.isPending) setSwitchCodOrder(null);
        }}
        title={LABELS.orders.SWITCH_COD_TITLE}
        className="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-surface-600">
            {switchCodOrder
              ? LABELS.orders.SWITCH_COD_CONFIRM_TEXT(
                  formatShortOrderCode(switchCodOrder.order_code),
                  formatCurrencyVND(Number(switchCodOrder.total_amount))
                )
              : ""}
          </p>
          <div className="flex justify-end gap-2">
            <ButtonCommon
              variant="outline"
              size="sm"
              onClick={() => setSwitchCodOrder(null)}
              disabled={switchToCodMutation.isPending}
            >
              {LABELS.orders.SWITCH_COD_DISMISS}
            </ButtonCommon>
            <ButtonCommon
              variant="primary"
              size="sm"
              isLoading={switchToCodMutation.isPending}
              onClick={() => {
                if (switchCodOrder) {
                  switchToCodMutation.mutate(switchCodOrder.id);
                }
              }}
            >
              {LABELS.orders.SWITCH_COD_CONFIRM}
            </ButtonCommon>
          </div>
        </div>
      </ModalCommon>

      <CancelRequestModal
        order={cancelRequestOrder}
        isSubmitting={requestCancel.isPending}
        onClose={() => setCancelRequestOrder(null)}
        onSubmit={(payload) => requestCancel.mutate(payload)}
      />

      <UserReturnRequestModal
        order={returnTargetOrder}
        open={Boolean(returnTargetOrder)}
        isSubmitting={createReturn.isPending}
        onClose={() => setReturnTargetOrder(null)}
        onSubmit={(payload) => createReturn.mutate(payload)}
      />
    </div>
  );
}
