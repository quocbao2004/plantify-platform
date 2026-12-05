import React, { useState, useMemo } from "react";
import {
  ShoppingBag,
  Clock,
  ArrowRight,
  Check,
  Eye,
  Pencil,
  RefreshCw,
  Search,
  Filter,
  Download,
  Sprout,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
} from "lucide-react";
import { LABELS } from "@/constants/labels";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TableCommon, type TableColumn } from "@/components/common/TableCommon";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { DateRangeCommon } from "@/components/common/DateRangeCommon";
import { exportCsv, formatCurrencyVND } from "@/utils";
import { useAdminOrders, useUpdateAdminOrderStatus } from "../hooks/useAdminOrders";
import { AdminOrder, AdminOrderStatus } from "../types";
import {
  ADMIN_ORDER_STATUS,
  ADMIN_ORDER_STATUS_CONFIG,
  ADMIN_ORDER_FILTER_OPTIONS,
  ADMIN_ORDER_TABS,
  ADMIN_ORDER_PAGE_SIZE_OPTIONS,
  DEFAULT_ADMIN_ORDER_PAGE_SIZE,
  ADMIN_ORDER_PAYMENT_METHOD,
  ADMIN_ORDER_PAYMENT_STATUS,
  formatShortOrderCode,
} from "../constants/orders";
import { AdminOrderDetailModal } from "../components/AdminOrderDetailModal";
import { AdminOrderStatusModal } from "../components/AdminOrderStatusModal";

export const AdminOrdersPage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(ADMIN_ORDER_STATUS.ALL);
  const [activeTab, setActiveTab] = useState<string>(ADMIN_ORDER_STATUS.ALL);
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_ADMIN_ORDER_PAGE_SIZE);

  // Modals state
  const [selectedOrderDetail, setSelectedOrderDetail] = useState<AdminOrder | null>(null);
  const [targetStatusOrder, setTargetStatusOrder] = useState<AdminOrder | null>(null);

  const effectiveStatus =
    activeTab !== ADMIN_ORDER_STATUS.ALL
      ? activeTab
      : statusFilter !== ADMIN_ORDER_STATUS.ALL
      ? statusFilter
      : undefined;

  const { data, isLoading, isFetching, refetch } = useAdminOrders({
    search: searchTerm.trim() || undefined,
    status: effectiveStatus,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    page,
    page_size: pageSize,
  });

  const { mutate: updateStatus, isPending: isUpdating } = useUpdateAdminOrderStatus();

  const orders = useMemo(() => data?.results ?? [], [data?.results]);
  const totalCount = data?.count ?? orders.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const startItem = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, totalCount);

  const stats = useMemo(() => {
    let pending = 0;
    let delivering = 0;
    let completed = 0;

    orders.forEach((o) => {
      if (o.status === ADMIN_ORDER_STATUS.PENDING) pending++;
      else if (o.status === ADMIN_ORDER_STATUS.DELIVERING) delivering++;
      else if (o.status === ADMIN_ORDER_STATUS.COMPLETED) completed++;
    });

    return {
      total: totalCount,
      pending,
      delivering,
      completed,
    };
  }, [orders, totalCount]);

  const handleTabChange = (key: string) => {
    setActiveTab(key);
    setStatusFilter(key);
    setPage(1);
  };

  const handleStatusFilterChange = (val: string) => {
    setStatusFilter(val);
    setActiveTab(val);
    setPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setPage(1);
  };

  const handlePageSizeChange = (value: string) => {
    const nextSize = Number(value) || DEFAULT_ADMIN_ORDER_PAGE_SIZE;
    setPageSize(nextSize);
    setPage(1);
  };

  const handleExportCsv = () => {
    if (orders.length === 0) return;
    const headers = [
      LABELS.admin.ORDERS_COL_ID,
      LABELS.admin.ORDERS_COL_CUSTOMER,
      LABELS.admin.ORDERS_LABEL_RECIPIENT_PHONE,
      LABELS.admin.ORDERS_COL_PRODUCT,
      LABELS.admin.ORDERS_COL_NOTE,
      LABELS.admin.ORDERS_COL_SHIPPER,
      LABELS.admin.ORDERS_COL_PAYMENT,
      LABELS.admin.ORDERS_COL_STATUS,
      LABELS.admin.ORDERS_COL_TOTAL,
    ];

    const rows = orders.map((order) => {
      const firstProduct = order.details?.[0]?.plant_name ?? "";
      const paymentText =
        order.payment?.status === ADMIN_ORDER_PAYMENT_STATUS.SUCCESS
          ? LABELS.admin.ORDERS_PAYMENT_PAID
          : order.payment?.method === ADMIN_ORDER_PAYMENT_METHOD.VNPAY
          ? LABELS.admin.ORDERS_PAYMENT_PENDING_VNPAY
          : LABELS.admin.ORDERS_PAYMENT_COD;
      const statusText =
        ADMIN_ORDER_STATUS_CONFIG[order.status]?.label ??
        order.status_display ??
        order.status;

      return [
        order.order_code,
        order.recipient_name,
        order.recipient_phone,
        firstProduct,
        order.notes?.trim() || LABELS.admin.ORDERS_NO_NOTES_SHORT,
        order.shipper_name || LABELS.admin.ORDERS_SHIPPER_UNASSIGNED,
        paymentText,
        statusText,
        order.total_amount,
      ];
    });

    exportCsv(LABELS.admin.ORDERS_CSV_FILENAME, headers, rows);
  };

  const handleConfirmStatusChange = (payload: {
    status: AdminOrderStatus;
    notes?: string;
  }) => {
    if (!targetStatusOrder) return;
    updateStatus(
      {
        id: targetStatusOrder.id,
        payload,
      },
      {
        onSuccess: () => {
          setTargetStatusOrder(null);
          if (selectedOrderDetail && selectedOrderDetail.id === targetStatusOrder.id) {
            setSelectedOrderDetail((prev) =>
              prev ? { ...prev, status: payload.status, notes: payload.notes || prev.notes } : null
            );
          }
        },
      }
    );
  };

  const columns: TableColumn<AdminOrder>[] = useMemo(
    () => [
      {
        key: "order_code",
        header: LABELS.admin.ORDERS_COL_ID,
        headerClassName: "whitespace-nowrap",
        render: (row) => (
          <div className="space-y-0.5 whitespace-nowrap">
            <span
              className="font-mono font-bold text-brand text-xs block"
              title={row.order_code}
            >
              #{formatShortOrderCode(row.order_code)}
            </span>
            <span className="text-[11px] text-surface-400 block">
              {row.created_at
                ? new Intl.DateTimeFormat("vi-VN", {
                    dateStyle: "short",
                    timeStyle: "short",
                  }).format(new Date(row.created_at))
                : LABELS.admin.STATUS_UNAVAILABLE}
            </span>
          </div>
        ),
      },
      {
        key: "recipient",
        header: LABELS.admin.ORDERS_COL_CUSTOMER,
        headerClassName: "whitespace-nowrap",
        render: (row) => (
          <div className="space-y-0.5 min-w-[125px]">
            <p className="font-semibold text-surface-900 text-xs">
              {row.recipient_name}
            </p>
            <p className="text-[11px] text-surface-500 font-mono">
              {row.recipient_phone}
            </p>
          </div>
        ),
      },
      {
        key: "products",
        header: LABELS.admin.ORDERS_COL_PRODUCT,
        headerClassName: "whitespace-nowrap",
        render: (row) => {
          const firstItem = row.details?.[0];
          const totalItems = row.items_count ?? row.details?.length ?? 0;
          const extraCount = Math.max(0, totalItems - 1);

          return (
            <div className="flex items-center gap-2.5 min-w-[165px]">
              {firstItem?.primary_image ? (
                <img
                  src={firstItem.primary_image}
                  alt={firstItem.plant_name || LABELS.admin.ORDERS_COL_PRODUCT}
                  className="w-9 h-9 rounded-lg object-cover border border-surface-200 shrink-0 bg-surface-50"
                />
              ) : (
                <div className="w-9 h-9 rounded-lg border border-surface-200 bg-surface-50 flex items-center justify-center text-brand shrink-0">
                  <Sprout className="w-4 h-4" />
                </div>
              )}
              <div className="min-w-0">
                <p className="font-medium text-surface-900 text-xs truncate max-w-[140px]">
                  {firstItem?.plant_name || LABELS.admin.ORDERS_ITEMS_COUNT_TEXT(totalItems)}
                </p>
                <p className="text-[11px] text-surface-500 truncate max-w-[140px]">
                  {firstItem?.plant_size
                    ? LABELS.admin.ORDERS_SIZE_PREFIX(firstItem.plant_size)
                    : LABELS.admin.ORDERS_ITEMS_COUNT_TEXT(totalItems)}
                  {extraCount > 0 ? ` · ${LABELS.admin.ORDERS_MORE_PRODUCTS(extraCount)}` : ""}
                </p>
              </div>
            </div>
          );
        },
      },
      {
        key: "notes",
        header: LABELS.admin.ORDERS_COL_NOTE,
        headerClassName: "whitespace-nowrap",
        render: (row) => {
          const noteText = row.notes?.trim();
          return (
            <p
              className={`text-xs max-w-[150px] truncate ${
                noteText ? "text-surface-700" : "text-surface-400"
              }`}
              title={noteText || LABELS.admin.ORDERS_NO_NOTES_SHORT}
            >
              {noteText || LABELS.admin.ORDERS_NO_NOTES_SHORT}
            </p>
          );
        },
      },
      {
        key: "shipper",
        header: LABELS.admin.ORDERS_COL_SHIPPER,
        headerClassName: "whitespace-nowrap",
        render: (row) =>
          row.shipper_name ? (
            <div className="space-y-0.5 min-w-[120px]">
              <p className="font-semibold text-surface-900 text-xs">
                {row.shipper_name}
              </p>
              {row.shipper_phone && (
                <p className="text-[11px] text-surface-500 font-mono">
                  {row.shipper_phone}
                </p>
              )}
            </div>
          ) : (
            <BadgeCommon variant="neutral" size="sm">
              {LABELS.admin.ORDERS_SHIPPER_UNASSIGNED}
            </BadgeCommon>
          ),
      },
      {
        key: "payment",
        header: LABELS.admin.ORDERS_COL_PAYMENT,
        headerClassName: "whitespace-nowrap",
        align: "center",
        render: (row) => {
          const paymentStatus = row.payment?.status;
          const paymentMethod = row.payment?.method;

          if (paymentStatus === ADMIN_ORDER_PAYMENT_STATUS.SUCCESS) {
            return (
              <BadgeCommon variant="success" size="sm">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  {LABELS.admin.ORDERS_PAYMENT_PAID}
                </span>
              </BadgeCommon>
            );
          }

          if (paymentStatus === ADMIN_ORDER_PAYMENT_STATUS.CANCELLED) {
            return (
              <BadgeCommon variant="error" size="sm">
                {LABELS.admin.ORDERS_PAYMENT_CANCELLED}
              </BadgeCommon>
            );
          }

          if (paymentMethod === ADMIN_ORDER_PAYMENT_METHOD.VNPAY) {
            return (
              <BadgeCommon variant="warning" size="sm">
                {LABELS.admin.ORDERS_PAYMENT_PENDING_VNPAY}
              </BadgeCommon>
            );
          }

          return (
            <BadgeCommon variant="neutral" size="sm">
              {LABELS.admin.ORDERS_PAYMENT_COD}
            </BadgeCommon>
          );
        },
      },
      {
        key: "status",
        header: LABELS.admin.ORDERS_COL_STATUS,
        headerClassName: "whitespace-nowrap",
        align: "center",
        render: (row) => {
          const config = ADMIN_ORDER_STATUS_CONFIG[row.status] ?? {
            label: row.status_display || row.status,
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
        },
      },
      {
        key: "total_amount",
        header: LABELS.admin.ORDERS_COL_TOTAL,
        headerClassName: "whitespace-nowrap",
        align: "right",
        render: (row) => {
          const amount =
            typeof row.total_amount === "string"
              ? parseFloat(row.total_amount) || 0
              : row.total_amount;
          return (
            <span className="font-bold text-surface-900 text-xs whitespace-nowrap">
              {formatCurrencyVND(amount)}
            </span>
          );
        },
      },
      {
        key: "actions",
        header: LABELS.admin.ORDERS_COL_ACTIONS,
        headerClassName: "whitespace-nowrap",
        align: "right",
        render: (row) => (
          <div className="flex items-center justify-end gap-1.5">
            <ButtonCommon
              variant="outline"
              size="sm"
              className="h-8 w-8 p-0 rounded-lg"
              title={LABELS.admin.ORDERS_ACTION_VIEW}
              aria-label={LABELS.admin.ORDERS_ACTION_VIEW}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedOrderDetail(row);
              }}
            >
              <Eye className="w-3.5 h-3.5 text-surface-600" />
            </ButtonCommon>

            <ButtonCommon
              variant="outline"
              size="sm"
              className="h-8 w-8 p-0 rounded-lg"
              title={LABELS.admin.ORDERS_ACTION_UPDATE_STATUS}
              aria-label={LABELS.admin.ORDERS_ACTION_UPDATE_STATUS}
              onClick={(e) => {
                e.stopPropagation();
                setTargetStatusOrder(row);
              }}
            >
              <Pencil className="w-3.5 h-3.5 text-surface-600" />
            </ButtonCommon>
          </div>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-surface-900 font-serif">
            {LABELS.admin.ORDERS_MGMT_TITLE}
          </h1>
          <p className="text-xs text-surface-500 mt-1">
            {LABELS.admin.ORDERS_MGMT_DESCRIPTION}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <ButtonCommon
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={orders.length === 0}
          >
            <Download className="w-3.5 h-3.5" />
            {LABELS.admin.ORDERS_ACTION_EXPORT_CSV}
          </ButtonCommon>

          <ButtonCommon
            variant="primary"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`}
            />
            {LABELS.admin.ORDERS_ACTION_REFRESH}
          </ButtonCommon>
        </div>
      </div>

      {/* 4 KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl border border-surface-200/80 bg-white shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-surface-500">
              {LABELS.admin.ORDERS_STAT_ALL}
            </p>
            <p className="text-2xl font-bold text-brand mt-2">{stats.total}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-brand">
            <ShoppingBag className="w-4 h-4" />
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-surface-200/80 bg-white shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-surface-500">
              {LABELS.admin.ORDERS_STAT_PENDING}
            </p>
            <p className="text-2xl font-bold text-surface-900 mt-2">{stats.pending}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-surface-200/80 bg-white shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-surface-500">
              {LABELS.admin.ORDERS_STAT_DELIVERING}
            </p>
            <p className="text-2xl font-bold text-surface-900 mt-2">{stats.delivering}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600">
            <ArrowRight className="w-4 h-4" />
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-surface-200/80 bg-white shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-surface-500">
              {LABELS.admin.ORDERS_STAT_COMPLETED}
            </p>
            <p className="text-2xl font-bold text-surface-900 mt-2">{stats.completed}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
            <Check className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Main Orders Card */}
      <div className="bg-white rounded-2xl border border-surface-200/80 shadow-2xs overflow-hidden">
        {/* Toolbar: Segmented Pill Tabs + Search + Filter */}
        <div className="p-4 border-b border-surface-100 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-100/80 overflow-x-auto max-w-full">
            {ADMIN_ORDER_TABS.map((tab) => {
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

          <div className="flex flex-wrap items-center gap-2.5">
            <DateRangeCommon
              dateFrom={dateFrom}
              dateTo={dateTo}
              onDateFromChange={(val) => {
                setDateFrom(val);
                setPage(1);
              }}
              onDateToChange={(val) => {
                setDateTo(val);
                setPage(1);
              }}
              onClear={() => {
                setDateFrom("");
                setDateTo("");
                setPage(1);
              }}
            />

            <div className="relative w-full sm:w-56">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-surface-400">
                <Search className="w-3.5 h-3.5" />
              </div>
              <TextFieldCommon
                value={searchTerm}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder={LABELS.admin.ORDERS_SEARCH_PLACEHOLDER}
                className="pl-8 h-9 text-xs"
                aria-label={LABELS.admin.ORDERS_SEARCH_LABEL}
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="w-40">
                <SelectCommon
                  options={ADMIN_ORDER_FILTER_OPTIONS}
                  value={statusFilter}
                  onChange={(e) => handleStatusFilterChange(e.target.value)}
                  className="h-9 text-xs"
                  aria-label={LABELS.admin.ORDERS_FILTER_STATUS_LABEL}
                />
              </div>
              <span className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-lg border border-surface-200 text-surface-500 bg-surface-50/50">
                <Filter className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>
        </div>

        {/* Orders Table */}
        <TableCommon
          columns={columns}
          data={orders}
          rowKey="id"
          isLoading={isLoading}
          emptyTitle={LABELS.admin.ORDERS_EMPTY_TITLE}
          emptyDescription={LABELS.admin.ORDERS_EMPTY_DESC}
          onRowClick={(row) => setSelectedOrderDetail(row)}
        />

        {/* Pagination Footer */}
        <div className="px-5 py-3.5 border-t border-surface-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-surface-50/40">
          <p className="text-xs text-surface-500">
            {LABELS.admin.ORDERS_PAGINATION_SUMMARY(startItem, endItem, totalCount)}
          </p>

          <div className="flex items-center gap-2">
            <div className="w-36">
              <SelectCommon
                options={ADMIN_ORDER_PAGE_SIZE_OPTIONS}
                value={String(pageSize)}
                onChange={(e) => handlePageSizeChange(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="flex items-center gap-1">
              <ButtonCommon
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0 rounded-lg"
                disabled={page <= 1}
                aria-label={LABELS.admin.ORDERS_PREV_PAGE}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </ButtonCommon>

              <span className="px-2.5 text-xs font-medium text-surface-700">
                {page} / {totalPages}
              </span>

              <ButtonCommon
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0 rounded-lg"
                disabled={page >= totalPages}
                aria-label={LABELS.admin.ORDERS_NEXT_PAGE}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </ButtonCommon>
            </div>
          </div>
        </div>
      </div>

      {/* Order Detail Modal */}
      <AdminOrderDetailModal
        order={selectedOrderDetail}
        open={Boolean(selectedOrderDetail)}
        onClose={() => setSelectedOrderDetail(null)}
        onRequestChangeStatus={(order) => setTargetStatusOrder(order)}
      />

      {/* Order Status Update Modal */}
      <AdminOrderStatusModal
        order={targetStatusOrder}
        open={Boolean(targetStatusOrder)}
        isLoading={isUpdating}
        onClose={() => setTargetStatusOrder(null)}
        onConfirm={handleConfirmStatusChange}
      />
    </div>
  );
};
