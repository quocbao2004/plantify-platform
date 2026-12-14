import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShoppingBag,
  Leaf,
  CalendarDays,
  Download,
  Filter,
  ChevronRight,
  RefreshCw,
  FileText,
  ArrowUpRight,
} from "lucide-react";
import { LABELS } from "@/constants/labels";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { LinkCommon } from "@/components/common/LinkCommon";
import { LoadingOverlay } from "@/components/common/LoadingOverlay";
import { TableCommon, type TableColumn } from "@/components/common/TableCommon";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { EmptyState } from "@/components/common/EmptyState";
import {
  RevenueChartCommon,
  type RevenueChartPoint,
} from "@/components/common/RevenueChartCommon";
import { exportCsv, formatCurrencyVND, formatShortOrderCode } from "@/utils";
import { useAuthStore } from "@/stores/authStore";
import { useAdminDashboard } from "../hooks/useAdminDashboard";
import {
  ADMIN_CONTRACT_STATUS_CONFIG,
  type AdminContractStatus,
} from "../constants/contracts";
import {
  DASHBOARD_CHART_TABS,
  DASHBOARD_ORDER_STATUS_MAP,
  DASHBOARD_TABS,
  DEFAULT_DASHBOARD_CHART_TAB,
  DEFAULT_DASHBOARD_TAB,
  type DashboardChartTabKey,
  type DashboardTabKey,
} from "../constants/dashboard";
import type {
  DashboardActionableContract,
  DashboardRecentOrder,
} from "../api/adminDashboardApi";

// ─── Sub-components ───────────────────────────────────────────────────────────

const StatCard: React.FC<{
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}> = ({ label, icon, children }) => (
  <div className="bg-white rounded-2xl border border-surface-200/80 p-5 shadow-xs hover:shadow-sm hover:border-surface-300 transition-all duration-200 flex flex-col justify-between">
    <div className="flex items-center justify-between mb-3">
      <p className="text-xs font-semibold text-surface-500 uppercase tracking-wider">
        {label}
      </p>
      <span className="w-9 h-9 rounded-xl bg-brand/10 text-brand flex items-center justify-center shrink-0 shadow-2xs">
        {icon}
      </span>
    </div>
    <div className="flex-1 flex flex-col justify-end">{children}</div>
  </div>
);

const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const normalized = status.toLowerCase();
  const config = DASHBOARD_ORDER_STATUS_MAP[normalized] || {
    label: status,
    variant: "default" as const,
    dotColor: "bg-surface-400",
  };

  return (
    <BadgeCommon
      variant={config.variant}
      size="sm"
      dot
      dotColor={config.dotColor}
    >
      {config.label}
    </BadgeCommon>
  );
};

const ActionableContractCard: React.FC<{
  item: DashboardActionableContract;
  onHandle: () => void;
}> = ({ item, onHandle }) => {
  const statusCfg =
    ADMIN_CONTRACT_STATUS_CONFIG[item.status as AdminContractStatus] ??
    ADMIN_CONTRACT_STATUS_CONFIG.PENDING;

  return (
    <div className="p-4 border-b border-surface-100/80 last:border-0 hover:bg-surface-50/60 transition-colors">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-full bg-brand/10 text-brand text-xs font-bold flex items-center justify-center shrink-0 ring-1 ring-brand/15">
          {item.initials}
        </div>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-surface-900 truncate">
              {item.customer_name}
            </p>
            <BadgeCommon
              variant={statusCfg.variant}
              size="sm"
              dot
              dotColor={statusCfg.dotColor}
            >
              {statusCfg.label}
            </BadgeCommon>
          </div>
          <p className="text-[11px] font-mono font-semibold text-brand-dark">
            {item.contract_code}
          </p>
          <p className="text-[11px] text-surface-500">
            {item.start_date} → {item.end_date} ·{" "}
            <strong className="text-surface-800">
              {formatCurrencyVND(item.total_value)}
            </strong>
          </p>
        </div>
      </div>
      <div className="flex justify-end mt-2.5">
        <ButtonCommon
          variant="ghost"
          size="sm"
          onClick={onHandle}
          className="text-xs text-brand font-semibold hover:text-brand-dark p-0 h-auto gap-1"
        >
          <span>{LABELS.admin.ACTIONABLE_CONTRACTS_HANDLE_BTN}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </ButtonCommon>
      </div>
    </div>
  );
};

// ─── Main Dashboard Page ──────────────────────────────────────────────────────

export const AdminDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] =
    useState<DashboardTabKey>(DEFAULT_DASHBOARD_TAB);
  const [chartTab, setChartTab] = useState<DashboardChartTabKey>(
    DEFAULT_DASHBOARD_CHART_TAB
  );
  const user = useAuthStore((s) => s.user);

  const { data, isLoading, isFetching, refetch } = useAdminDashboard();

  const stats = data?.stats;
  const recentOrders = data?.recent_orders ?? [];
  const monthlyRevenue = data?.monthly_revenue ?? [];
  const actionableContracts = data?.actionable_contracts ?? [];

  const chartData: RevenueChartPoint[] = useMemo(
    () =>
      monthlyRevenue.map((item) => ({
        label: item.label,
        value:
          chartTab === "purchase"
            ? item.purchase_revenue
            : chartTab === "rental"
            ? item.rental_revenue
            : item.total_revenue,
      })),
    [monthlyRevenue, chartTab]
  );

  const filteredRecentOrders = useMemo(() => {
    if (activeTab === "orders") {
      return recentOrders.filter((o) => o.order_type !== "rental");
    }
    if (activeTab === "requests") {
      return recentOrders.filter((o) => o.order_type === "rental");
    }
    return recentOrders;
  }, [recentOrders, activeTab]);

  const handleExportReport = () => {
    if (recentOrders.length === 0) return;
    const headers = [
      LABELS.admin.ORDERS_COL_ID,
      LABELS.admin.ORDERS_COL_CUSTOMER,
      LABELS.admin.ORDERS_COL_PRODUCT,
      LABELS.admin.ORDERS_COL_NOTE,
      LABELS.admin.ORDERS_COL_STATUS,
      LABELS.admin.ORDERS_COL_TOTAL,
    ];
    const rows = recentOrders.map((order) => [
      order.id,
      order.customer_name,
      order.product_name,
      order.special_note || LABELS.admin.NO_NOTE,
      DASHBOARD_ORDER_STATUS_MAP[order.status.toLowerCase()]?.label ??
        order.status,
      order.total ?? 0,
    ]);
    exportCsv(LABELS.admin.DASHBOARD_CSV_FILENAME, headers, rows);
  };

  const orderColumns: TableColumn<DashboardRecentOrder>[] = useMemo(
    () => [
      {
        key: "id",
        header: LABELS.admin.ORDERS_COL_ID,
        headerClassName: "whitespace-nowrap",
        render: (row) => (
          <span
            className="font-mono text-xs font-semibold text-brand tracking-wide bg-brand/5 px-2 py-0.5 rounded border border-brand/15 whitespace-nowrap inline-block"
            title={row.id}
          >
            #{formatShortOrderCode(row.id)}
          </span>
        ),
      },
      {
        key: "customer_name",
        header: LABELS.admin.ORDERS_COL_CUSTOMER,
        headerClassName: "whitespace-nowrap",
        render: (row) => (
          <span className="text-xs font-semibold text-surface-900 block truncate max-w-[140px]">
            {row.customer_name}
          </span>
        ),
      },
      {
        key: "product_name",
        header: LABELS.admin.ORDERS_COL_PRODUCT,
        headerClassName: "whitespace-nowrap",
        render: (row) => (
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50/80 text-brand shrink-0 flex items-center justify-center border border-emerald-100/80 shadow-2xs">
              <Leaf className="w-4 h-4" />
            </div>
            <span className="text-xs text-surface-700 font-medium leading-tight line-clamp-1">
              {row.product_name}
            </span>
          </div>
        ),
      },
      {
        key: "special_note",
        header: LABELS.admin.ORDERS_COL_NOTE,
        headerClassName: "whitespace-nowrap",
        render: (row) => (
          <span className="text-xs text-surface-500 max-w-[160px] truncate block italic">
            {row.special_note || LABELS.admin.NO_NOTE}
          </span>
        ),
      },
      {
        key: "status",
        header: LABELS.admin.ORDERS_COL_STATUS,
        headerClassName: "whitespace-nowrap",
        render: (row) => <StatusBadge status={row.status} />,
      },
      {
        key: "total",
        header: LABELS.admin.ORDERS_COL_TOTAL,
        headerClassName: "whitespace-nowrap",
        align: "right",
        render: (row) => (
          <span className="text-xs font-bold text-surface-900 tracking-tight">
            {row.total != null
              ? formatCurrencyVND(row.total)
              : LABELS.admin.STATUS_UNAVAILABLE}
          </span>
        ),
      },
    ],
    []
  );

  const purchaseRevenue = stats?.purchase_revenue ?? 0;
  const rentalRevenue = stats?.rental_revenue ?? 0;
  const currentYear = new Date().getFullYear();

  return (
    <div className="space-y-6 relative">
      {isLoading ? (
        <LoadingOverlay message={LABELS.common.LOADING_DATA} />
      ) : null}

      {/* Page Title & Controls (No All-Time Dropdown) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-1">
        <div>
          <h1 className="text-2xl font-bold text-surface-900 tracking-tight font-sans">
            {LABELS.admin.DASHBOARD_TITLE}
          </h1>
          <p className="text-xs sm:text-sm text-surface-500 mt-1">
            {LABELS.admin.DASHBOARD_GREETING(
              user?.full_name || LABELS.admin.HEADER_ADMIN_ROLE
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 flex-wrap">
          <ButtonCommon
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5 h-9 px-3.5 text-xs font-medium rounded-lg border-surface-200 bg-white hover:bg-surface-50 shadow-2xs"
            aria-label={LABELS.common.RELOAD}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">{LABELS.common.RELOAD}</span>
          </ButtonCommon>

          <ButtonCommon
            variant="outline"
            size="sm"
            onClick={handleExportReport}
            disabled={recentOrders.length === 0}
            className="gap-1.5 h-9 px-3.5 text-xs font-medium rounded-lg border-surface-200 bg-white hover:bg-surface-50 shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-surface-500" />
            {LABELS.admin.EXPORT_REPORT}
          </ButtonCommon>
        </div>
      </div>

      {/* ── Tier 1: 4 KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-5">
        {/* 1. Tổng doanh thu + tách Mua cây / Thuê cây */}
        <StatCard
          label={LABELS.admin.STAT_REVENUE}
          icon={<CalendarDays className="w-4 h-4" />}
        >
          <p className="text-2xl lg:text-[26px] font-bold text-surface-900 tracking-tight leading-none mt-2">
            {stats
              ? formatCurrencyVND(stats.revenue)
              : LABELS.admin.STATUS_UNAVAILABLE}
          </p>
          <div className="mt-2.5 space-y-1 text-xs">
            <p className="text-emerald-700 font-medium">
              {LABELS.admin.STAT_REVENUE_PURCHASE(
                formatCurrencyVND(purchaseRevenue)
              )}
            </p>
            <p className="text-blue-700 font-medium">
              {LABELS.admin.STAT_REVENUE_RENTAL(
                formatCurrencyVND(rentalRevenue)
              )}
            </p>
          </div>
          {stats?.total_refunds ? (
            <p className="text-[11px] text-surface-400 mt-1">
              {LABELS.admin.STAT_REVENUE_REFUND_NOTE(
                formatCurrencyVND(stats.total_refunds)
              )}
            </p>
          ) : null}
        </StatCard>

        {/* 2. Đơn hàng */}
        <StatCard
          label={LABELS.admin.STAT_ORDERS}
          icon={<ShoppingBag className="w-4 h-4" />}
        >
          <div className="flex items-baseline mt-2">
            <p className="text-2xl lg:text-[26px] font-bold text-surface-900 tracking-tight leading-none">
              {stats?.total_orders ?? 0}
            </p>
            <span className="text-sm font-normal text-surface-500 ml-1.5">
              {LABELS.admin.UNIT_ORDER}
            </span>
          </div>
          <p className="text-xs font-medium text-amber-600 mt-2.5 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
            {LABELS.admin.STAT_ORDERS_PENDING(stats?.pending_orders ?? 0)}
          </p>
        </StatCard>

        {/* 3. Hợp đồng thuê */}
        <StatCard
          label={LABELS.admin.STAT_CONTRACTS_TITLE}
          icon={<FileText className="w-4 h-4" />}
        >
          <div className="flex items-baseline mt-2">
            <p className="text-2xl lg:text-[26px] font-bold text-surface-900 tracking-tight leading-none">
              {stats?.active_contracts ?? 0}
            </p>
            <span className="text-sm font-normal text-surface-500 ml-1.5">
              {LABELS.admin.STAT_ACTIVE_CONTRACTS(stats?.active_contracts ?? 0)}
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-amber-600 font-medium inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
              {LABELS.admin.STAT_CONTRACTS_PENDING(
                stats?.pending_contracts ?? 0
              )}
            </span>
            {(stats?.cancellation_pending_contracts ?? 0) > 0 && (
              <span className="text-rose-600 font-medium">
                ·{" "}
                {LABELS.admin.STAT_CONTRACTS_CANCEL_PENDING(
                  stats?.cancellation_pending_contracts ?? 0
                )}
              </span>
            )}
            {(stats?.expiring_contracts ?? 0) > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 border border-rose-200 text-[11px] font-semibold">
                {LABELS.admin.STAT_EXPIRING_CONTRACTS(
                  stats?.expiring_contracts ?? 0
                )}
              </span>
            )}
          </div>
        </StatCard>

        {/* 4. Kho cây & Phụ kiện */}
        <StatCard
          label={LABELS.admin.STAT_INVENTORY}
          icon={<Leaf className="w-4 h-4" />}
        >
          <div className="flex items-baseline mt-2">
            <p className="text-2xl lg:text-[26px] font-bold text-surface-900 tracking-tight leading-none">
              {stats?.total_inventory ?? 0}
            </p>
            <span className="text-sm font-normal text-surface-500 ml-1.5">
              {LABELS.admin.UNIT_PRODUCT}
            </span>
          </div>
          {stats && stats.total_inventory > 0 ? (
            <div className="mt-2.5">
              <div className="w-full h-2 rounded-full bg-surface-100 overflow-hidden flex gap-0.5">
                <div
                  style={{
                    width: `${
                      (stats.inventory_indoor / stats.total_inventory) * 100
                    }%`,
                  }}
                  className="bg-brand h-full rounded-l-full"
                />
                <div
                  style={{
                    width: `${
                      (stats.inventory_desktop / stats.total_inventory) * 100
                    }%`,
                  }}
                  className="bg-brand/50 h-full"
                />
                <div
                  style={{
                    width: `${
                      (stats.inventory_accessory / stats.total_inventory) * 100
                    }%`,
                  }}
                  className="bg-brand/20 h-full rounded-r-full"
                />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[11px] text-surface-500">
                {[
                  {
                    label: LABELS.admin.INVENTORY_INDOOR,
                    value: stats.inventory_indoor,
                    color: "bg-brand",
                  },
                  {
                    label: LABELS.admin.INVENTORY_DESKTOP,
                    value: stats.inventory_desktop,
                    color: "bg-brand/50",
                  },
                  {
                    label: LABELS.admin.INVENTORY_ACCESSORY,
                    value: stats.inventory_accessory,
                    color: "bg-brand/20",
                  },
                ].map((item) => (
                  <span
                    key={item.label}
                    className="inline-flex items-center gap-1.5"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${item.color} shrink-0`}
                    />
                    <span>
                      {item.value} {item.label}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-surface-400 mt-2.5">
              {LABELS.common.LOADING_DATA}
            </p>
          )}
        </StatCard>
      </div>

      {/* ── Tier 2: Monthly Revenue Bar Chart (Tất cả / Mua cây / Thuê cây) ── */}
      <div className="bg-white rounded-2xl border border-surface-200/80 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-surface-900 tracking-tight">
              {LABELS.admin.CHART_TITLE}
            </h2>
            <p className="text-xs text-surface-500 mt-0.5">
              {LABELS.admin.CHART_SUBTITLE(currentYear)}
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-surface-100 border border-surface-200/60 self-start sm:self-auto">
            {DASHBOARD_CHART_TABS.map((tab) => {
              const isActive = chartTab === tab.key;
              return (
                <ButtonCommon
                  key={tab.key}
                  type="button"
                  variant="unstyled"
                  size="unstyled"
                  onClick={() => setChartTab(tab.key)}
                  className={`px-3 py-1.5 text-xs rounded-lg transition-all ${
                    isActive
                      ? "bg-white text-surface-900 font-semibold shadow-2xs"
                      : "text-surface-600 font-medium hover:text-surface-900"
                  }`}
                >
                  {tab.label}
                </ButtonCommon>
              );
            })}
          </div>
        </div>

        <RevenueChartCommon
          data={chartData}
          emptyText={LABELS.admin.CHART_EMPTY}
        />
      </div>

      {/* ── Tier 3: Recent Orders Table (8 cols) + Actionable Rental Contracts (4 cols) ── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 cols: Orders & Rental Requests */}
        <div className="xl:col-span-8 bg-white rounded-2xl border border-surface-200/80 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-surface-100 flex items-center justify-between min-h-[64px]">
            <h2 className="text-lg sm:text-xl font-bold text-surface-900 tracking-tight">
              {LABELS.admin.ORDERS_SECTION_TITLE}
            </h2>
            <LinkCommon
              to="/admin/orders"
              className="text-xs font-semibold text-brand hover:text-brand-dark flex items-center gap-1 transition-colors"
            >
              {LABELS.admin.ORDERS_VIEW_ALL}
              <ChevronRight className="w-3.5 h-3.5" />
            </LinkCommon>
          </div>

          <div>
            {/* Filter Tabs */}
            <div className="flex items-center justify-between px-6 py-2.5 bg-surface-50/50 border-b border-surface-100 gap-3">
              <div className="flex items-center gap-1.5">
                {DASHBOARD_TABS.map((tab) => (
                  <ButtonCommon
                    key={tab.key}
                    variant={activeTab === tab.key ? "primary" : "ghost"}
                    size="sm"
                    onClick={() => setActiveTab(tab.key)}
                    className={`h-8 px-3 text-xs font-medium rounded-lg transition-all ${
                      activeTab === tab.key
                        ? "bg-surface-900 text-white shadow-xs hover:bg-surface-800"
                        : "text-surface-600 hover:text-surface-900 hover:bg-surface-200/60"
                    }`}
                  >
                    {tab.label}
                  </ButtonCommon>
                ))}
              </div>
              <ButtonCommon
                variant="ghost"
                size="sm"
                className="gap-1.5 text-surface-500 hover:text-surface-800 text-xs h-8 px-2.5"
              >
                <Filter className="w-3.5 h-3.5" />
                {LABELS.admin.ORDERS_FILTER}
              </ButtonCommon>
            </div>

            <TableCommon
              columns={orderColumns}
              data={filteredRecentOrders}
              rowKey="id"
              isLoading={isLoading}
              emptyTitle={LABELS.admin.EMPTY_ORDERS}
              onRowClick={(row) =>
                navigate(
                  row.order_type === "rental"
                    ? "/admin/contracts"
                    : "/admin/orders"
                )
              }
            />

            <div className="px-6 py-3.5 border-t border-surface-100 flex items-center gap-3 bg-emerald-50/30">
              <div className="w-8 h-8 rounded-lg bg-brand/10 text-brand flex items-center justify-center shrink-0 shadow-2xs">
                <Leaf className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-surface-800">
                  {LABELS.admin.ORDERS_FOOTER_TIP}
                </p>
                <p className="text-[11px] text-surface-500 mt-0.5">
                  {LABELS.admin.ORDERS_FOOTER_SUB}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 cols: Actionable Rental Contracts */}
        <div className="xl:col-span-4 bg-white rounded-2xl border border-surface-200/80 shadow-xs overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-surface-100 flex items-center justify-between min-h-[64px]">
            <h2 className="text-base font-bold text-surface-900 tracking-tight">
              {LABELS.admin.ACTIONABLE_CONTRACTS_TITLE}
            </h2>
            <span className="w-8 h-8 rounded-lg bg-surface-100 text-surface-500 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </span>
          </div>

          <div className="flex-1 divide-y divide-surface-100">
            {actionableContracts.length > 0 ? (
              actionableContracts.map((item) => (
                <ActionableContractCard
                  key={item.id}
                  item={item}
                  onHandle={() => navigate("/admin/contracts")}
                />
              ))
            ) : (
              <div className="p-8">
                <EmptyState
                  title={LABELS.admin.ACTIONABLE_CONTRACTS_EMPTY}
                  className="border-none bg-transparent p-4"
                />
              </div>
            )}
          </div>

          <div className="p-4 border-t border-surface-100 bg-surface-50/30">
            <LinkCommon
              to="/admin/contracts"
              className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-surface-200 text-xs font-semibold text-surface-700 hover:text-surface-900 hover:bg-white hover:border-surface-300 transition-all shadow-2xs"
            >
              {LABELS.admin.ACTIONABLE_CONTRACTS_VIEW_ALL}
              <ChevronRight className="w-3.5 h-3.5" />
            </LinkCommon>
          </div>
        </div>
      </div>
    </div>
  );
};
