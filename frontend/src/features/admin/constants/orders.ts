import { LABELS } from "@/constants/labels";
import { PREPARING_STATUSES } from "@/constants/orderStatus";
import { BadgeVariant } from "@/components/common/BadgeCommon";
import type { AdminOrder, AdminOrderStatus } from "../types";

export interface StatusConfig {
  label: string;
  variant: BadgeVariant;
  dotColor: string;
  badgeClassName?: string;
}

export const ADMIN_ORDER_STATUS = {
  ALL: "ALL",
  PENDING: "PENDING",
  PAID: "PAID",
  PROCESSING: "PROCESSING",
  DELIVERING: "DELIVERING",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
} as const;

export const ADMIN_ORDER_STATUSES: readonly AdminOrderStatus[] = [
  "PENDING",
  "PAID",
  "PROCESSING",
  "DELIVERING",
  "COMPLETED",
  "CANCELLED",
] as const;

export const ADMIN_ORDER_STATUS_CONFIG: Record<AdminOrderStatus, StatusConfig> = {
  PENDING: {
    label: LABELS.admin.ORDERS_STATUS_PENDING,
    variant: "warning",
    dotColor: "bg-amber-500",
  },
  PAID: {
    label: LABELS.admin.ORDERS_STATUS_PAID,
    variant: "info",
    dotColor: "bg-sky-500",
  },
  PROCESSING: {
    label: LABELS.admin.ORDERS_STATUS_PROCESSING,
    variant: "info",
    dotColor: "bg-sky-500",
  },
  DELIVERING: {
    label: LABELS.admin.ORDERS_STATUS_DELIVERING,
    variant: "info",
    dotColor: "bg-indigo-500",
  },
  COMPLETED: {
    label: LABELS.admin.ORDERS_STATUS_COMPLETED,
    variant: "success",
    dotColor: "bg-emerald-500",
  },
  CANCELLED: {
    label: LABELS.admin.ORDERS_STATUS_CANCELLED,
    variant: "error",
    dotColor: "bg-rose-500",
  },
};

export const ADMIN_ORDER_FILTER_OPTIONS = [
  { value: "ALL", label: LABELS.admin.ORDERS_FILTER_ALL },
  { value: "PENDING", label: LABELS.admin.ORDERS_STATUS_PENDING },
  { value: PREPARING_STATUSES, label: LABELS.admin.ORDERS_TAB_PROCESSING },
  { value: "DELIVERING", label: LABELS.admin.ORDERS_STATUS_DELIVERING },
  { value: "COMPLETED", label: LABELS.admin.ORDERS_STATUS_COMPLETED },
  { value: "CANCELLED", label: LABELS.admin.ORDERS_STATUS_CANCELLED },
] as const;

const NEXT_STATUSES: Record<AdminOrderStatus, readonly AdminOrderStatus[]> = {
  PENDING: ["PROCESSING", "CANCELLED"],
  PAID: ["DELIVERING"],
  PROCESSING: ["DELIVERING", "CANCELLED"],
  DELIVERING: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

/** Trạng thái hiện tại và các bước chuyển được, khớp với update_order_status ở backend. */
export function orderStatusOptions({ status, payment, cancel_request }: Pick<AdminOrder, "status" | "payment" | "cancel_request">) {
  const isVnpay = payment?.method === ADMIN_ORDER_PAYMENT_METHOD.VNPAY;
  // Đơn VNPay chưa trả tiền thì tự chuyển khi có kết quả thanh toán, đã trả rồi thì không hủy tại đây.
  const next = NEXT_STATUSES[status].filter(
    (value) =>
      (!isVnpay || (status !== "PENDING" && value !== "CANCELLED")) &&
      // Khách đang chờ duyệt hủy thì chưa được giao.
      !(value === "DELIVERING" && cancel_request?.status === "PENDING"),
  );
  return [status, ...next].map((value) => ({ value, label: ADMIN_ORDER_STATUS_CONFIG[value].label }));
}

export const ADMIN_ORDER_TABS = [
  { key: "ALL", label: LABELS.admin.ORDERS_TAB_ALL },
  { key: "PENDING", label: LABELS.admin.ORDERS_TAB_PENDING },
  { key: PREPARING_STATUSES, label: LABELS.admin.ORDERS_TAB_PROCESSING },
  { key: "DELIVERING", label: LABELS.admin.ORDERS_TAB_DELIVERING },
  { key: "COMPLETED", label: LABELS.admin.ORDERS_TAB_COMPLETED },
  { key: "CANCELLED", label: LABELS.admin.ORDERS_TAB_CANCELLED },
] as const;

export const DEFAULT_ADMIN_ORDER_PAGE_SIZE = 10;

export const ADMIN_ORDER_PAGE_SIZE_OPTIONS = [
  { value: "10", label: LABELS.admin.ORDERS_PAGE_SIZE_OPTION(10) },
  { value: "20", label: LABELS.admin.ORDERS_PAGE_SIZE_OPTION(20) },
  { value: "50", label: LABELS.admin.ORDERS_PAGE_SIZE_OPTION(50) },
] as const;

export const ADMIN_ORDER_PAYMENT_STATUS = {
  SUCCESS: "SUCCESS",
  CANCELLED: "CANCELLED",
  PENDING: "PENDING",
} as const;

export const ADMIN_ORDER_PAYMENT_METHOD = {
  CASH: "CASH",
  VNPAY: "VNPAY",
} as const;

export { ORDER_CODE_SHORT_LENGTH, formatShortOrderCode } from "@/utils/formatOrderCode";
