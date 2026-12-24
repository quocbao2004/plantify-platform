import React, { useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, Play, RefreshCw, Search, Sparkles, UserCheck } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { formatDateTime } from "@/utils";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TableCommon, type TableColumn } from "@/components/common/TableCommon";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import {
  useAdminMaintenanceTasks,
  useAutoAssignMaintenanceTasks,
  useRunRentalScheduler,
  useSchedulerRuns,
  useUpdateAdminMaintenanceTask,
} from "../hooks/useAdminMaintenance";
import { useAdminStaffList } from "../hooks/useAdminStaff";
import {
  MAINTENANCE_HEALTH_CONFIG,
  MAINTENANCE_STATUS_CONFIG,
  MAINTENANCE_TABS,
  MAINTENANCE_TYPE_LABELS,
} from "../constants/maintenance";
import { AdminMaintenanceTask } from "../types";
import { AdminMaintenanceAssignModal } from "../components/AdminMaintenanceAssignModal";

export const AdminMaintenancePage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [staffFilter, setStaffFilter] = useState("ALL");
  const [assignTarget, setAssignTarget] = useState<AdminMaintenanceTask | null>(null);

  const queryParams = useMemo(() => {
    const isUnassigned = activeTab === "UNASSIGNED";
    return {
      search: searchTerm.trim() || undefined,
      status: activeTab !== "ALL" && !isUnassigned ? activeTab : undefined,
      unassigned: isUnassigned || undefined,
      staff: staffFilter !== "ALL" ? staffFilter : undefined,
    };
  }, [activeTab, searchTerm, staffFilter]);

  const { data, isLoading, isFetching, refetch } = useAdminMaintenanceTasks(queryParams);
  const { data: staffData } = useAdminStaffList();
  const { mutate: updateTask, isPending: isUpdating } = useUpdateAdminMaintenanceTask();
  const { mutate: autoAssign, isPending: isAutoAssigning } = useAutoAssignMaintenanceTasks();
  const { mutate: runScheduler, isPending: isRunningScheduler } = useRunRentalScheduler();
  const lastRun = useSchedulerRuns().data?.[0];

  const tasks = useMemo(() => data?.results ?? [], [data?.results]);
  const staffList = useMemo(() => staffData ?? [], [staffData]);

  const stats = useMemo(() => {
    let unassigned = 0;
    let scheduled = 0;
    let completed = 0;
    tasks.forEach((t) => {
      if (!t.staff) unassigned += 1;
      if (t.status === "SCHEDULED") scheduled += 1;
      if (t.status === "COMPLETED") completed += 1;
    });
    return { total: data?.count ?? tasks.length, unassigned, scheduled, completed };
  }, [tasks, data?.count]);

  const staffOptions = [
    { value: "ALL", label: "Tất cả nhân viên" },
    { value: "UNASSIGNED", label: "Chưa phân công" },
    ...staffList.map((s) => ({ value: s.id, label: s.user.full_name })),
  ];

  const columns: TableColumn<AdminMaintenanceTask>[] = useMemo(
    () => [
      {
        key: "task_code",
        header: "Mã việc",
        render: (row) => (
          <div>
            <span className="font-mono font-bold text-xs text-surface-900 block">{row.task_code}</span>
            <span className="text-[11px] text-surface-400">
              {MAINTENANCE_TYPE_LABELS[row.task_type] ?? row.task_type}
            </span>
          </div>
        ),
      },
      {
        key: "contract",
        header: "Hợp đồng & Địa điểm",
        render: (row) => (
          <div className="max-w-[240px] space-y-0.5">
            <p className="font-mono text-xs font-semibold text-surface-800">{row.contract_code}</p>
            <p className="text-xs text-surface-700">{row.recipient_name} · {row.recipient_phone}</p>
            <p className="text-[11px] text-surface-400 truncate" title={row.delivery_address}>
              {row.delivery_address}
            </p>
          </div>
        ),
      },
      {
        key: "scheduled_date",
        header: "Lịch dự kiến",
        render: (row) => (
          <span className="text-xs text-surface-700 whitespace-nowrap">
            {new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(
              new Date(row.scheduled_date)
            )}
          </span>
        ),
      },
      {
        key: "staff",
        header: "Nhân viên phụ trách",
        render: (row) =>
          row.staff_name ? (
            <div>
              <p className="text-xs font-semibold text-surface-900">{row.staff_name}</p>
              {row.staff_phone && <p className="text-[11px] font-mono text-surface-500">{row.staff_phone}</p>}
            </div>
          ) : (
            <BadgeCommon variant="warning" size="sm">Chưa phân công</BadgeCommon>
          ),
      },
      {
        key: "health",
        header: "Tình trạng cây",
        render: (row) => {
          const cfg = MAINTENANCE_HEALTH_CONFIG[row.health_status];
          return <BadgeCommon variant={cfg.variant} size="sm">{cfg.label}</BadgeCommon>;
        },
      },
      {
        key: "status",
        header: "Trạng thái",
        render: (row) => {
          const cfg = MAINTENANCE_STATUS_CONFIG[row.status];
          return (
            <BadgeCommon variant={cfg.variant} size="sm" dot dotColor={cfg.dotColor}>
              {cfg.label}
            </BadgeCommon>
          );
        },
      },
      {
        key: "actions",
        header: "Thao tác",
        align: "right",
        render: (row) => (
          <ButtonCommon
            variant="secondary"
            size="sm"
            disabled={row.status === "COMPLETED" || row.status === "CANCELLED"}
            onClick={() => setAssignTarget(row)}
            className="h-7 px-2 text-xs"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>{LABELS.admin.MAINTENANCE_ACTION_ASSIGN}</span>
          </ButtonCommon>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-serif text-surface-900 tracking-tight">
            {LABELS.admin.MAINTENANCE_MGMT_TITLE}
          </h1>
          <p className="text-sm text-surface-500 mt-1">
            {LABELS.admin.MAINTENANCE_MGMT_DESCRIPTION}
          </p>
          <p className={`text-xs mt-1 ${lastRun?.error ? "text-rose-600" : "text-surface-500"}`}>
            {lastRun
              ? LABELS.admin.SCHEDULER_LAST_RUN(
                  formatDateTime(lastRun.finished_at ?? lastRun.started_at),
                  lastRun.trigger_display,
                  Boolean(lastRun.error),
                )
              : LABELS.admin.SCHEDULER_NEVER_RAN}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ButtonCommon
            variant="outline"
            size="sm"
            onClick={() => runScheduler(7)}
            isLoading={isRunningScheduler}
            className="flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{LABELS.admin.MAINTENANCE_ACTION_RUN_SCHEDULER}</span>
          </ButtonCommon>
          <ButtonCommon
            variant="primary"
            size="sm"
            onClick={() => autoAssign({ horizon_days: 7 })}
            isLoading={isAutoAssigning}
            className="flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{LABELS.admin.MAINTENANCE_ACTION_AUTO_ASSIGN}</span>
          </ButtonCommon>
          <ButtonCommon
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isLoading || isFetching}
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
          </ButtonCommon>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-surface-200 bg-white">
          <span className="text-xs font-semibold text-surface-500 uppercase">Tổng lịch</span>
          <p className="text-2xl font-bold text-surface-900 mt-2 font-mono">{stats.total}</p>
        </div>
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40">
          <span className="text-xs font-semibold text-amber-700 uppercase">Chưa phân công</span>
          <p className="text-2xl font-bold text-amber-900 mt-2 font-mono">{stats.unassigned}</p>
        </div>
        <div className="p-4 rounded-xl border border-sky-200 bg-sky-50/40">
          <span className="text-xs font-semibold text-sky-700 uppercase flex items-center gap-1">
            <CalendarClock className="w-3.5 h-3.5" /> Đã lên lịch
          </span>
          <p className="text-2xl font-bold text-sky-900 mt-2 font-mono">{stats.scheduled}</p>
        </div>
        <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40">
          <span className="text-xs font-semibold text-emerald-700 uppercase flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> {MAINTENANCE_STATUS_CONFIG.COMPLETED.label}
          </span>
          <p className="text-2xl font-bold text-emerald-900 mt-2 font-mono">{stats.completed}</p>
        </div>
      </div>

      <div className="space-y-3 bg-white p-4 rounded-xl border border-surface-200">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-surface-100">
          {MAINTENANCE_TABS.map((tab) => (
            <ButtonCommon
              key={tab.key}
              type="button"
              variant={activeTab === tab.key ? "primary" : "ghost"}
              size="sm"
              onClick={() => setActiveTab(tab.key)}
              className="text-xs whitespace-nowrap"
            >
              {tab.label}
            </ButtonCommon>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-8 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-surface-400 pointer-events-none" />
            <TextFieldCommon
              id="maintenance-search"
              type="search"
              hideLabel
              label={LABELS.admin.MAINTENANCE_SEARCH_PLACEHOLDER}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={LABELS.admin.MAINTENANCE_SEARCH_PLACEHOLDER}
              className="w-full text-xs pl-9"
            />
          </div>
          <div className="sm:col-span-4">
            <SelectCommon
              id="maintenance-staff-filter"
              label="Lọc nhân viên"
              hideLabel
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              options={staffOptions}
              className="w-full text-xs"
            />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-surface-200 overflow-hidden">
        <div className="p-4 border-b border-surface-100">
          <p className="text-xs font-semibold text-surface-700">
            {LABELS.admin.MAINTENANCE_TOTAL(data?.count ?? tasks.length)}
          </p>
        </div>
        <TableCommon
          columns={columns}
          data={tasks}
          rowKey="id"
          isLoading={isLoading}
          emptyTitle={LABELS.admin.MAINTENANCE_EMPTY_TITLE}
          emptyDescription={LABELS.admin.MAINTENANCE_EMPTY_DESC}
        />
      </div>

      <AdminMaintenanceAssignModal
        task={assignTarget}
        staffList={staffList}
        open={Boolean(assignTarget)}
        isLoading={isUpdating}
        onClose={() => setAssignTarget(null)}
        onSubmit={(id, payload) => {
          updateTask(
            { id, payload },
            { onSuccess: () => setAssignTarget(null) }
          );
        }}
      />
    </div>
  );
};
