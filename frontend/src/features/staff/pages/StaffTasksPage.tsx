import { nowDate } from "@/utils/clock";
import React, { useState } from "react";
import { CalendarCheck, CalendarClock, ClipboardList, RefreshCw, Truck } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { LoadingOverlay } from "@/components/common/LoadingOverlay";
import { EmptyState } from "@/components/common/EmptyState";
import { ADMIN_SHIPMENT_STATUS_CONFIG, shipmentCod } from "@/features/admin/constants/shipping";
import { MAINTENANCE_STATUS_CONFIG } from "@/features/admin/constants/maintenance";
import { AdminMaintenanceTask, AdminShipment } from "@/features/admin/types";
import {
  useAcceptShipment,
  useCompleteMaintenance,
  useStaffMyTasks,
  useStartDelivery,
  useStartMaintenance,
  useSubmitShipmentPOD,
} from "../hooks/useStaffTasks";
import { StaffSubmitPODModal } from "../components/StaffSubmitPODModal";
import { StaffHandoverModal } from "../components/StaffHandoverModal";
import { StaffFailedDeliveryModal } from "../components/StaffFailedDeliveryModal";
import { StaffCompleteCareModal } from "../components/StaffCompleteCareModal";
import { StaffReplacementModal } from "../components/StaffReplacementModal";
import { StaffRecallModal } from "../components/StaffRecallModal";
import { StaffWorkReport } from "../components/StaffWorkReport";
import { StaffWorkSchedule } from "../components/StaffWorkSchedule";

const T = LABELS.staff;
const formatDay = (value: Date) => new Intl.DateTimeFormat("vi-VN").format(value);

/** Ngày hẹn còn ở tương lai (so theo ngày, không theo giờ). */
function notYetDay(value?: string | null): Date | null {
  if (!value) return null;
  const day = new Date(value);
  const today = nowDate();
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return startOf(day) > startOf(today) ? day : null;
}

function startLabel(shipment: AdminShipment) {
  if (shipment.ship_type === "RETURN" || shipment.return_assets?.length) return T.ACTION_START_RECALL;
  if (shipment.ship_type === "REPLACEMENT" || shipment.replacement) return T.ACTION_START_REPLACEMENT;
  return T.ACTION_START_DELIVERY;
}

export const StaffTasksPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<"SHIPMENTS" | "MAINTENANCE" | "SCHEDULE" | "REPORT">("SHIPMENTS");
  const [statusFilter, setStatusFilter] = useState<"OPEN" | "ALL">("OPEN");
  const [podTarget, setPodTarget] = useState<AdminShipment | null>(null);
  const [careTarget, setCareTarget] = useState<AdminMaintenanceTask | null>(null);
  const [handoverTarget, setHandoverTarget] = useState<AdminShipment | null>(null);
  const [failedTarget, setFailedTarget] = useState<AdminShipment | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<AdminShipment | null>(null);
  const [recallTarget, setRecallTarget] = useState<AdminShipment | null>(null);

  const { data, isLoading, isFetching, refetch } = useStaffMyTasks(statusFilter);
  const { mutate: acceptShipment, isPending: isAccepting } = useAcceptShipment();
  const { mutate: startDelivery, isPending: isStartingDelivery } = useStartDelivery();
  const { mutate: submitPOD, isPending: isSubmittingPOD } = useSubmitShipmentPOD();
  const { mutate: startMaintenance, isPending: isStartingCare } = useStartMaintenance();
  const { mutate: completeMaintenance, isPending: isCompletingCare } = useCompleteMaintenance();

  if (isLoading) {
    return <LoadingOverlay message={LABELS.common.LOADING_DATA} className="min-h-[360px]" />;
  }

  const shipments = data?.shipments ?? [];
  const maintenanceTasks = data?.maintenance_tasks ?? [];
  const summary = data?.summary ?? {
    open_shipments: 0,
    pending_confirm_shipments: 0,
    waiting_customer_shipments: 0,
    open_maintenance: 0,
  };
  const summaryCards: [string, number][] = [
    [T.SUMMARY_OPEN_SHIPMENTS, summary.open_shipments],
    [T.SUMMARY_PENDING_CONFIRM, summary.pending_confirm_shipments],
    [T.SUMMARY_WAITING_CUSTOMER, summary.waiting_customer_shipments ?? 0],
    [T.SUMMARY_OPEN_MAINTENANCE, summary.open_maintenance],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-surface-200">
        <div>
          <h1 className="text-2xl font-bold font-serif text-surface-900">{LABELS.staff.PORTAL_TITLE}</h1>
          <p className="text-xs text-surface-500 mt-1">{LABELS.staff.PORTAL_DESCRIPTION}</p>
        </div>
        <div className="flex items-center gap-2">
          <ButtonCommon
            variant={statusFilter === "OPEN" ? "primary" : "outline"}
            size="sm"
            onClick={() => setStatusFilter("OPEN")}
          >
            {LABELS.staff.FILTER_OPEN}
          </ButtonCommon>
          <ButtonCommon
            variant={statusFilter === "ALL" ? "primary" : "outline"}
            size="sm"
            onClick={() => setStatusFilter("ALL")}
          >
            {LABELS.staff.FILTER_ALL}
          </ButtonCommon>
          <ButtonCommon variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
          </ButtonCommon>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryCards.map(([label, value]) => (
          <div key={label} className="p-4 rounded-lg border border-surface-200 bg-white">
            <p className="text-xs text-surface-500 font-medium">{label}</p>
            <p className="text-2xl font-bold font-mono text-surface-900 mt-1">{value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-surface-200 pb-3">
        <ButtonCommon
          variant={activeTab === "SHIPMENTS" ? "primary" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("SHIPMENTS")}
        >
          <Truck className="w-4 h-4" />
          <span>{LABELS.staff.TAB_SHIPMENTS} ({shipments.length})</span>
        </ButtonCommon>
        <ButtonCommon
          variant={activeTab === "MAINTENANCE" ? "primary" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("MAINTENANCE")}
        >
          <CalendarCheck className="w-4 h-4" />
          <span>{LABELS.staff.TAB_MAINTENANCE} ({maintenanceTasks.length})</span>
        </ButtonCommon>
        <ButtonCommon
          variant={activeTab === "SCHEDULE" ? "primary" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("SCHEDULE")}
        >
          <CalendarClock className="w-4 h-4" />
          <span>{T.TAB_SCHEDULE}</span>
        </ButtonCommon>
        <ButtonCommon
          variant={activeTab === "REPORT" ? "primary" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("REPORT")}
        >
          <ClipboardList className="w-4 h-4" />
          <span>{T.TAB_REPORT}</span>
        </ButtonCommon>
      </div>

      {activeTab === "REPORT" ? (
        <StaffWorkReport />
      ) : activeTab === "SCHEDULE" ? (
        <StaffWorkSchedule />
      ) : activeTab === "SHIPMENTS" ? (
        shipments.length === 0 ? (
          <EmptyState title={LABELS.staff.EMPTY_SHIPMENTS} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {shipments.map((s) => {
              const base = ADMIN_SHIPMENT_STATUS_CONFIG[s.status] ?? { label: s.status, variant: "default" as const, dotColor: "bg-surface-400" };
              // Cây thuê đã bàn giao thì chờ khách xác nhận trên web, không phải admin.
              const waitingCustomer = s.status === "DELIVERED_PENDING_CONFIRM" && Boolean(s.handover_assets?.length);
              const cfg = waitingCustomer ? { ...base, label: LABELS.staff.STATUS_WAITING_CUSTOMER } : base;
              return (
                <div key={s.id} className="p-4 rounded-lg border border-surface-200 bg-white space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-bold text-surface-900">{s.ship_code} · {s.order_code}</p>
                      {s.ship_type && T.SHIP_TYPES[s.ship_type] ? (
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-brand mt-0.5">
                          {T.SHIP_TYPES[s.ship_type]}
                        </p>
                      ) : null}
                      <p className="text-sm font-semibold text-surface-900 mt-0.5">{s.recipient_name} · {s.recipient_phone}</p>
                    </div>
                    <BadgeCommon variant={s.status === "ASSIGNED" && s.is_accepted ? "success" : cfg.variant} size="sm" dot
                      dotColor={s.status === "ASSIGNED" && s.is_accepted ? "bg-emerald-500" : cfg.dotColor}>
                      {s.status === "ASSIGNED" && s.is_accepted ? MESSAGES.STAFF_SHIPMENT_ACCEPTED : cfg.label}
                    </BadgeCommon>
                  </div>
                  <p className="text-xs text-surface-600">{s.delivery_address || s.shipping_address}</p>
                  {s.scheduled_date ? (
                    <p className="text-xs text-surface-500">{T.SCHEDULED_FOR(formatDay(new Date(s.scheduled_date)))}</p>
                  ) : null}
                  {s.status === "ASSIGNED" && !s.is_accepted ? (
                    <p className="text-xs text-amber-800">{T.NOT_ACCEPTED_HINT}</p>
                  ) : null}
                  {s.replacement ? (
                    <p className="text-xs font-medium text-amber-800">
                      {LABELS.staff.SWAP_LINE(s.replacement.old_asset_code, s.replacement.new_asset_code, s.replacement.plant_name)}
                    </p>
                  ) : null}
                  <div className="flex items-center justify-between text-xs text-surface-500 pt-2 border-t border-surface-100">
                    <span>COD: <strong className="text-brand">{shipmentCod(s).expectedText}</strong></span>
                    <div className="flex items-center gap-2">
                      {s.status === "ASSIGNED" && !s.is_accepted && (
                        <ButtonCommon size="sm" variant="primary" disabled={isAccepting} onClick={() => acceptShipment(s.id)}>
                          {T.ACTION_ACCEPT}
                        </ButtonCommon>
                      )}
                      {s.status === "ASSIGNED" && s.is_accepted && (() => {
                        const early = notYetDay(s.scheduled_date);
                        const canStartEarly = s.ship_type === "DELIVERY" || s.ship_type === "PURCHASE";
                        return (
                          <ButtonCommon
                            size="sm"
                            variant="secondary"
                            disabled={isStartingDelivery || Boolean(early && !canStartEarly)}
                            title={early && !canStartEarly ? T.NOT_YET_DAY(formatDay(early)) : undefined}
                            onClick={() => startDelivery({ id: s.id, early: Boolean(early && canStartEarly) })}
                          >
                            {early && !canStartEarly ? T.NOT_YET_DAY(formatDay(early)) : startLabel(s)}
                          </ButtonCommon>
                        );
                      })()}
                      {/* Bàn giao, thu hồi, đổi cây và báo giao không thành chỉ làm khi đã bắt đầu chuyến. */}
                      {s.status === "SHIPPING" &&
                        (s.replacement ? (
                          <ButtonCommon size="sm" variant="primary" onClick={() => setReplaceTarget(s)}>
                            {T.ACTION_REPLACE}
                          </ButtonCommon>
                        ) : s.return_assets?.length ? (
                          <ButtonCommon size="sm" variant="primary" onClick={() => setRecallTarget(s)}>
                            {T.ACTION_RECALL}
                          </ButtonCommon>
                        ) : s.handover_assets?.length ? (
                          <>
                            <ButtonCommon size="sm" variant="outline" className="text-red-600" onClick={() => setFailedTarget(s)}>
                              {T.ACTION_FAILED}
                            </ButtonCommon>
                            <ButtonCommon size="sm" variant="primary" onClick={() => setHandoverTarget(s)}>
                              {T.ACTION_HANDOVER}
                            </ButtonCommon>
                          </>
                        ) : (
                          <ButtonCommon size="sm" variant="primary" onClick={() => setPodTarget(s)}>
                            {T.ACTION_SUBMIT_POD}
                          </ButtonCommon>
                        ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : maintenanceTasks.length === 0 ? (
        <EmptyState title={LABELS.staff.EMPTY_MAINTENANCE} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {maintenanceTasks.map((t) => {
            const cfg = MAINTENANCE_STATUS_CONFIG[t.status];
            // Lượt kiểm tra sự cố (48h) được đến sớm; các lượt khác phải đợi đến ngày hẹn.
            const early = t.task_type === "ISSUE_CHECK" ? null : notYetDay(t.scheduled_date);
            return (
              <div key={t.id} className="p-4 rounded-lg border border-surface-200 bg-white space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs font-bold text-surface-900">{t.task_code} · {t.contract_code}</p>
                    <p className="text-sm font-semibold text-surface-900 mt-0.5">{t.title}</p>
                  </div>
                  <BadgeCommon variant={cfg.variant} size="sm" dot dotColor={cfg.dotColor}>{cfg.label}</BadgeCommon>
                </div>
                <p className="text-xs text-surface-600">{t.recipient_name} · {t.recipient_phone}</p>
                <p className="text-xs text-surface-500">{t.delivery_address}</p>
                <div className="flex items-center justify-between text-xs text-surface-500 pt-2 border-t border-surface-100">
                  <span>{new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(t.scheduled_date))}</span>
                  <div className="flex items-center gap-2">
                    {early && t.status === "SCHEDULED" ? (
                      <span className="text-xs font-medium text-amber-800">{T.NOT_YET_DAY(formatDay(early))}</span>
                    ) : null}
                    {t.status === "SCHEDULED" && !early && (
                      <ButtonCommon size="sm" variant="secondary" disabled={isStartingCare} onClick={() => startMaintenance(t.id)}>
                        {LABELS.staff.ACTION_START_CARE}
                      </ButtonCommon>
                    )}
                    {(t.status === "SCHEDULED" || t.status === "IN_PROGRESS") && !early && (
                      <ButtonCommon size="sm" variant="primary" onClick={() => setCareTarget(t)}>
                        {LABELS.staff.ACTION_OPEN_CARE}
                      </ButtonCommon>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <StaffHandoverModal shipment={handoverTarget} onClose={() => setHandoverTarget(null)} />
      <StaffFailedDeliveryModal shipment={failedTarget} onClose={() => setFailedTarget(null)} />
      <StaffReplacementModal shipment={replaceTarget} onClose={() => setReplaceTarget(null)} />
      <StaffRecallModal shipment={recallTarget} onClose={() => setRecallTarget(null)} />

      <StaffSubmitPODModal
        shipment={podTarget}
        open={Boolean(podTarget)}
        isLoading={isSubmittingPOD}
        onClose={() => setPodTarget(null)}
        onSubmit={(shipmentId, payload) => submitPOD({ shipmentId, payload }, { onSuccess: () => setPodTarget(null) })}
      />

      <StaffCompleteCareModal
        task={careTarget}
        open={Boolean(careTarget)}
        isLoading={isCompletingCare}
        onClose={() => setCareTarget(null)}
        onSubmit={(taskId, payload) => completeMaintenance({ taskId, payload }, { onSuccess: () => setCareTarget(null) })}
      />
    </div>
  );
};
