import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { LABELS } from "@/constants/labels";
import type {
  CancelRequestReason,
  OrderStatus,
  ReturnRequestReason,
  ReturnRequestStatus,
  ReturnRequestType,
} from "../types";

export const USER_ORDER_TAB_KEYS = {
  ALL: "ALL",
  PENDING: "PENDING",
  PROCESSING: "PROCESSING",
  DELIVERING: "DELIVERING",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
  RETURNS: "RETURNS",
  RENTALS: "RENTALS",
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
  { key: USER_ORDER_TAB_KEYS.RETURNS, label: LABELS.orders.TAB_RETURNS },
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
    dotColor: "bg-sky-500",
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

export const USER_RETURN_STATUS_CONFIG: Record<
  ReturnRequestStatus,
  { label: string; variant: BadgeVariant; dotColor: string }
> = {
  PENDING: {
    label: LABELS.orders.RETURN_STATUS_PENDING,
    variant: "warning",
    dotColor: "bg-amber-500",
  },
  APPROVED: {
    label: LABELS.orders.RETURN_STATUS_APPROVED,
    variant: "info",
    dotColor: "bg-blue-500",
  },
  REJECTED: {
    label: LABELS.orders.RETURN_STATUS_REJECTED,
    variant: "error",
    dotColor: "bg-rose-500",
  },
  COMPLETED: {
    label: LABELS.orders.RETURN_STATUS_COMPLETED,
    variant: "success",
    dotColor: "bg-emerald-500",
  },
  CANCELLED: {
    label: LABELS.orders.RETURN_STATUS_CANCELLED,
    variant: "neutral",
    dotColor: "bg-surface-400",
  },
};

export const USER_RETURN_TYPE_OPTIONS: readonly {
  value: ReturnRequestType;
  label: string;
}[] = [
  { value: "EXCHANGE", label: LABELS.orders.RETURN_TYPE_EXCHANGE },
  { value: "REFUND", label: LABELS.orders.RETURN_TYPE_REFUND },
  { value: "CARE_SUPPORT", label: LABELS.orders.RETURN_TYPE_CARE_SUPPORT },
] as const;

export const USER_RETURN_REASON_OPTIONS: readonly {
  value: ReturnRequestReason;
  label: string;
}[] = [
  { value: "DAMAGED_TRANSIT", label: LABELS.orders.RETURN_REASON_DAMAGED_TRANSIT },
  { value: "WRONG_ITEM", label: LABELS.orders.RETURN_REASON_WRONG_ITEM },
  { value: "DISEASE_14D", label: LABELS.orders.RETURN_REASON_DISEASE_14D },
  { value: "NOT_AS_DESCRIBED", label: LABELS.orders.RETURN_REASON_NOT_AS_DESCRIBED },
  { value: "OTHER", label: LABELS.orders.RETURN_REASON_OTHER },
] as const;

export const USER_CANCEL_REASON_OPTIONS: { value: CancelRequestReason; label: string }[] = [
  { value: "CHANGED_MIND", label: LABELS.orders.CANCEL_REQUEST.REASON_CHANGED_MIND },
  { value: "ORDERED_WRONG", label: LABELS.orders.CANCEL_REQUEST.REASON_ORDERED_WRONG },
  { value: "WAITED_TOO_LONG", label: LABELS.orders.CANCEL_REQUEST.REASON_WAITED_TOO_LONG },
  { value: "OTHER", label: LABELS.orders.RETURN_REASON_OTHER },
];

export const USER_RETURN_MAX_PROOF_IMAGES = 4;
export const USER_RETURN_PROOF_ACCEPT = "image/jpeg,image/png,image/webp,image/gif";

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
