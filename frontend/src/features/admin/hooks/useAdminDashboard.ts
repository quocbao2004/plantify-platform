import { useQuery } from "@tanstack/react-query";
import {
  adminDashboardApi,
  adminSidebarApi,
  type AdminDashboardResponse,
} from "../api/adminDashboardApi";
import {
  DEFAULT_ADMIN_DASHBOARD_PERIOD,
  type AdminDashboardPeriod,
} from "../constants/dashboard";

export const ADMIN_DASHBOARD_QUERY_KEY = ["admin-dashboard-summary"] as const;

export const useAdminDashboard = (
  period: AdminDashboardPeriod = DEFAULT_ADMIN_DASHBOARD_PERIOD
) => {
  return useQuery<AdminDashboardResponse>({
    queryKey: [...ADMIN_DASHBOARD_QUERY_KEY, period],
    queryFn: () => adminDashboardApi.getSummary(period),
    staleTime: 1000 * 60 * 2,
  });
};

export const ADMIN_SIDEBAR_COUNTS_QUERY_KEY = ["admin-sidebar-counts"] as const;

/** Số việc chờ trên sidebar; cập nhật mỗi phút, lỗi thì im lặng (menu vẫn dùng được). */
export const useAdminSidebarCounts = () =>
  useQuery({
    queryKey: ADMIN_SIDEBAR_COUNTS_QUERY_KEY,
    queryFn: adminSidebarApi.getCounts,
    refetchInterval: 60_000,
    staleTime: 30_000,
    meta: { silentError: true },
  });
