import { LABELS } from "@/constants/labels";
import type { BadgeVariant } from "@/components/common/BadgeCommon";

export const ADMIN_DASHBOARD_PERIOD = {
  ALL: "all",
  TODAY: "today",
  LAST_7_DAYS: "7d",
  THIS_MONTH: "this_month",
} as const;

export type AdminDashboardPeriod =
  (typeof ADMIN_DASHBOARD_PERIOD)[keyof typeof ADMIN_DASHBOARD_PERIOD];

export const DEFAULT_ADMIN_DASHBOARD_PERIOD: AdminDashboardPeriod =
  ADMIN_DASHBOARD_PERIOD.ALL;

export const ADMIN_DASHBOARD_PERIOD_OPTIONS = [
  { value: ADMIN_DASHBOARD_PERIOD.ALL, label: LABELS.admin.PERIOD_ALL_TIME },
  { value: ADMIN_DASHBOARD_PERIOD.TODAY, label: LABELS.admin.PERIOD_TODAY },
  { value: ADMIN_DASHBOARD_PERIOD.LAST_7_DAYS, label: LABELS.admin.PERIOD_LAST_7_DAYS },
  { value: ADMIN_DASHBOARD_PERIOD.THIS_MONTH, label: LABELS.admin.PERIOD_THIS_MONTH },
] as const;

export const DASHBOARD_ORDER_STATUS_MAP: Record<
  string,
  { label: string; variant: BadgeVariant; dotColor: string }
> = {
  pending: {
    label: LABELS.admin.STATUS_PENDING,
    variant: "warning",
    dotColor: "bg-amber-500",
  },
  pending_payment: {
    label: LABELS.admin.STATUS_PENDING,
    variant: "warning",
    dotColor: "bg-amber-500",
  },
  paid: {
    label: LABELS.admin.STATUS_DONE,
    variant: "success",
    dotColor: "bg-emerald-500",
  },
  approved: {
    label: LABELS.rentals.MY_RENTALS_STATUS_APPROVED,
    variant: "info",
    dotColor: "bg-sky-500",
  },
  active: {
    label: LABELS.admin.CONTRACTS_STATUS_ACTIVE,
    variant: "success",
    dotColor: "bg-emerald-500",
  },
  cancellation_pending: {
    label: LABELS.admin.CONTRACTS_STATUS_CANCELLATION_PENDING,
    variant: "warning",
    dotColor: "bg-orange-500",
  },
  delivering: {
    label: LABELS.admin.STATUS_DELIVERING,
    variant: "info",
    dotColor: "bg-blue-500",
  },
  done: {
    label: LABELS.admin.STATUS_DONE,
    variant: "success",
    dotColor: "bg-emerald-500",
  },
  completed: {
    label: LABELS.admin.STATUS_DONE,
    variant: "success",
    dotColor: "bg-emerald-500",
  },
  cancelled: {
    label: LABELS.admin.STATUS_CANCELLED,
    variant: "error",
    dotColor: "bg-rose-500",
  },
};

export const CONSULT_STATUS = {
  NOT_CALLED: "not_called",
  SUPPORTED: "supported",
} as const;

export const DASHBOARD_CONSULT_STATUS_MAP: Record<
  string,
  { label: string; className: string }
> = {
  [CONSULT_STATUS.NOT_CALLED]: {
    label: LABELS.admin.STATUS_NOT_CALLED,
    className: "text-amber-600",
  },
  [CONSULT_STATUS.SUPPORTED]: {
    label: LABELS.admin.STATUS_SUPPORTED,
    className: "text-emerald-600",
  },
};

export const DASHBOARD_TABS = [
  { key: "all", label: LABELS.admin.ORDERS_TAB_ALL },
  { key: "orders", label: LABELS.admin.ORDERS_TAB_ORDERS },
  { key: "requests", label: LABELS.admin.ORDERS_TAB_REQUESTS },
] as const;

export type DashboardTabKey = (typeof DASHBOARD_TABS)[number]["key"];

export const DEFAULT_DASHBOARD_TAB: DashboardTabKey = DASHBOARD_TABS[0].key;

export const DASHBOARD_CHART_TABS = [
  { key: "all", label: LABELS.admin.CHART_TAB_ALL },
  { key: "purchase", label: LABELS.admin.CHART_TAB_PURCHASE },
  { key: "rental", label: LABELS.admin.CHART_TAB_RENTAL },
] as const;

export type DashboardChartTabKey = (typeof DASHBOARD_CHART_TABS)[number]["key"];

export const DEFAULT_DASHBOARD_CHART_TAB: DashboardChartTabKey =
  DASHBOARD_CHART_TABS[0].key;
