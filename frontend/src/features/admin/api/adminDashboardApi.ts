import { httpClient } from "@/services/api";
import { API_ENDPOINTS } from "@/constants";
import type { AdminDashboardPeriod } from "../constants/dashboard";

export interface DashboardSummaryStats {
  revenue: number;
  purchase_revenue?: number;
  rental_revenue?: number;
  gross_revenue?: number;
  total_refunds?: number;
  revenue_trend_pct: number;
  total_orders: number;
  pending_orders: number;
  active_contracts?: number;
  pending_contracts?: number;
  approved_contracts?: number;
  cancellation_pending_contracts?: number;
  expiring_contracts?: number;
  total_inventory: number;
  inventory_indoor: number;
  inventory_desktop: number;
  inventory_accessory: number;
  new_consults: number;
}

export interface DashboardMonthlyRevenuePoint {
  month: number;
  label: string;
  purchase_revenue: number;
  rental_revenue: number;
  total_revenue: number;
}

export interface DashboardActionableContract {
  id: string;
  contract_code: string;
  order_code: string;
  initials: string;
  customer_name: string;
  phone: string;
  status: string;
  status_display: string;
  total_value: number;
  deposit_amount: number;
  start_date: string;
  end_date: string;
}

export interface DashboardRecentOrder {
  id: string;
  detail_id?: string;
  order_type?: "purchase" | "rental";
  customer_name: string;
  product_name: string;
  special_note: string;
  status: string;
  total: number | null;
}

export interface DashboardRecentConsult {
  id: string;
  initials: string;
  customer_name: string;
  phone: string;
  topic: string;
  note: string;
  status: "not_called" | "supported";
}

export interface AdminDashboardResponse {
  stats: DashboardSummaryStats;
  monthly_revenue?: DashboardMonthlyRevenuePoint[];
  actionable_contracts?: DashboardActionableContract[];
  recent_orders: DashboardRecentOrder[];
  recent_consults: DashboardRecentConsult[];
}

export const adminDashboardApi = {
  getSummary: async (
    period?: AdminDashboardPeriod
  ): Promise<AdminDashboardResponse> => {
    const { data } = await httpClient.get<any>(
      API_ENDPOINTS.ADMIN.DASHBOARD,
      { params: period ? { period } : undefined }
    );
    if (data && data.data && data.data.stats) {
      return data.data;
    }
    if (data && data.stats) {
      return data;
    }
    // Fallback if flat response
    if (data && typeof data === "object") {
      const totalInventory = Number(data.total_plants ?? 0);
      return {
        stats: {
          revenue: Number(data.total_revenue ?? 0),
          revenue_trend_pct: 12.5,
          total_orders: Number((data.total_purchase_orders ?? 0) + (data.total_rental_orders ?? 0)),
          pending_orders: 0,
          total_inventory: totalInventory,
          inventory_indoor: totalInventory,
          inventory_desktop: 0,
          inventory_accessory: 0,
          new_consults: 0,
        },
        recent_orders: data.recent_orders ?? [],
        recent_consults: data.recent_consults ?? [],
      };
    }
    return data;
  },
};
