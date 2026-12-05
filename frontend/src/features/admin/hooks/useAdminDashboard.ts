import { useQuery } from "@tanstack/react-query";
import {
  adminDashboardApi,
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
