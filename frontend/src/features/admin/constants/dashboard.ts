import { LABELS } from "@/constants/labels";
import { ADMIN_ORDER_STATUS_CONFIG, type StatusConfig } from "./orders";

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

/** Dashboard trả mã trạng thái viết thường; nhãn và màu lấy chung với trang Đơn hàng. */
export const DASHBOARD_ORDER_STATUS_MAP: Record<string, StatusConfig> = Object.fromEntries(
  Object.entries(ADMIN_ORDER_STATUS_CONFIG).map(([status, config]) => [status.toLowerCase(), config]),
);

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

export const DASHBOARD_REVENUE_VIEWS = [
  { key: "all", label: LABELS.admin.REVENUE_CHART_ALL },
  { key: "purchase", label: LABELS.admin.REVENUE_CHART_PURCHASE },
  { key: "rental", label: LABELS.admin.REVENUE_CHART_RENTAL },
] as const;
export type DashboardRevenueView = (typeof DASHBOARD_REVENUE_VIEWS)[number]["key"];
export const DEFAULT_DASHBOARD_REVENUE_VIEW: DashboardRevenueView = DASHBOARD_REVENUE_VIEWS[0].key;
export const DASHBOARD_NEW_PURCHASE_STATUSES = ["pending", "pending_payment"] as const;

export type DashboardTabKey = (typeof DASHBOARD_TABS)[number]["key"];

export const DEFAULT_DASHBOARD_TAB: DashboardTabKey = DASHBOARD_TABS[0].key;
