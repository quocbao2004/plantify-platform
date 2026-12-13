import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { LABELS } from "@/constants/labels";
import type { OrderStatus } from "../types";

export const USER_ORDER_TAB_KEYS = {
  ALL: "ALL",
  PENDING: "PENDING",
  PROCESSING: "PROCESSING",
  DELIVERING: "DELIVERING",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
} as const;

export type UserOrderTabKey =
  (typeof USER_ORDER_TAB_KEYS)[keyof typeof USER_ORDER_TAB_KEYS];

export const USER_ORDER_TABS = [
  { key: USER_ORDER_TAB_KEYS.ALL, label: LABELS.orders.TAB_ALL },
  { key: USER_ORDER_TAB_KEYS.PENDING, label: LABELS.orders.TAB_PENDING },
  { key: USER_ORDER_TAB_KEYS.PROCESSING, label: LABELS.orders.TAB_PROCESSING },
  { key: USER_ORDER_TAB_KEYS.DELIVERING, label: LABELS.orders.TAB_DELIVERING },
  { key: USER_ORDER_TAB_KEYS.COMPLETED, label: LABELS.orders.TAB_COMPLETED },
  { key: USER_ORDER_TAB_KEYS.CANCELLED, label: LABELS.orders.TAB_CANCELLED },
] as const;

export const USER_ORDER_STATUS_CONFIG: Record<
  OrderStatus,
  { label: string; variant: BadgeVariant; dotColor: string }
> = {
  PENDING: {
    label: LABELS.orders.STATUS_PENDING,
    variant: "warning",
    dotColor: "bg-amber-500",
  },
  PAID: {
    label: LABELS.orders.STATUS_PAID,
    variant: "info",
    dotColor: "bg-sky-500",
  },
  PROCESSING: {
    label: LABELS.orders.STATUS_PROCESSING,
    variant: "info",
    dotColor: "bg-blue-500",
  },
  DELIVERING: {
    label: LABELS.orders.STATUS_DELIVERING,
    variant: "info",
    dotColor: "bg-indigo-500",
  },
  COMPLETED: {
    label: LABELS.orders.STATUS_COMPLETED,
    variant: "success",
    dotColor: "bg-emerald-500",
  },
  CANCELLED: {
    label: LABELS.orders.STATUS_CANCELLED,
    variant: "error",
    dotColor: "bg-rose-500",
  },
};

export const USER_ORDER_PAYMENT_METHOD = {
  CASH: "CASH",
  VNPAY: "VNPAY",
} as const;

export const USER_ORDER_PAYMENT_STATUS = {
  PENDING: "PENDING",
  SUCCESS: "SUCCESS",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
} as const;
