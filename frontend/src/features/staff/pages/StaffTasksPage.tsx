import React, { useState } from "react";
import { CalendarCheck, RefreshCw, Truck } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { LoadingOverlay } from "@/components/common/LoadingOverlay";
import { EmptyState } from "@/components/common/EmptyState";
import { ADMIN_SHIPMENT_STATUS_CONFIG } from "@/features/admin/constants/shipping";
import { MAINTENANCE_STATUS_CONFIG } from "@/features/admin/constants/maintenance";
import { AdminMaintenanceTask, AdminShipment } from "@/features/admin/types";
import { formatCurrencyVND } from "@/utils";
import {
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

export const StaffTasksPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<"SHIPMENTS" | "MAINTENANCE">("SHIPMENTS");
  const [statusFilter, setStatusFilter] = useState<"OPEN" | "ALL">("OPEN");
  const [podTarget, setPodTarget] = useState<AdminShipment | null>(null);
  const [careTarget, setCareTarget] = useState<AdminMaintenanceTask | null>(null);
  const [handoverTarget, setHandoverTarget] = useState<AdminShipment | null>(null);
  const [failedTarget, setFailedTarget] = useState<AdminShipment | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<AdminShipment | null>(null);
  const [recallTarget, setRecallTarget] = useState<AdminShipment | null>(null);

  const { data, isLoading, isFetching, refetch } = useStaffMyTasks(statusFilter);
  const { mutate: startDelivery, isPending: isStartingDelivery } = useStartDelivery();
  const { mutate: submitPOD, isPending: isSubmittingPOD } = useSubmitShipmentPOD();
  const { mutate: startMaintenance, isPending: isStartingCare } = useStartMaintenance();
  const { mutate: completeMaintenance, isPending: isCompletingCare } = useCompleteMaintenance();

  if (isLoading) {
    return <LoadingOverlay message={LABELS.common.LOADING_DATA} className="min-h-[360px]" />;
  }

  const shipments = data?.shipments ?? [];
  const maintenanceTasks = data?.maintenance_tasks ?? [];
  const summary = data?.summary ?? { open_shipments: 0, pending_confirm_shipments: 0, open_maintenance: 0 };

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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-lg border border-surface-200 bg-white">
          <p className="text-xs text-surface-500 font-medium">{LABELS.staff.SUMMARY_OPEN_SHIPMENTS}</p>
          <p className="text-2xl font-bold font-mono text-surface-900 mt-1">{summary.open_shipments}</p>
        </div>
        <div className="p-4 rounded-lg border border-surface-200 bg-white">
          <p className="text-xs text-surface-500 font-medium">{LABELS.staff.SUMMARY_PENDING_CONFIRM}</p>
          <p className="text-2xl font-bold font-mono text-surface-900 mt-1">{summary.pending_confirm_shipments}</p>
        </div>
        <div className="p-4 rounded-lg border border-surface-200 bg-white">
          <p className="text-xs text-surface-500 font-medium">{LABELS.staff.SUMMARY_OPEN_MAINTENANCE}</p>
          <p className="text-2xl font-bold font-mono text-surface-900 mt-1">{summary.open_maintenance}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-surface-200 pb-3">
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
      </div>

      {activeTab === "SHIPMENTS" ? (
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
                      <p className="text-sm font-semibold text-surface-900 mt-0.5">{s.recipient_name} · {s.recipient_phone}</p>
                    </div>
                    <BadgeCommon variant={cfg.variant} size="sm" dot dotColor={cfg.dotColor}>{cfg.label}</BadgeCommon>
                  </div>
                  <p className="text-xs text-surface-600">{s.delivery_address || s.shipping_address}</p>
                  {s.replacement ? (
                    <p className="text-xs font-medium text-amber-800">
                      {LABELS.staff.SWAP_LINE(s.replacement.old_asset_code, s.replacement.new_asset_code, s.replacement.plant_name)}
                    </p>
                  ) : null}
                  <div className="flex items-center justify-between text-xs text-surface-500 pt-2 border-t border-surface-100">
                    <span>COD: <strong className="text-brand">{formatCurrencyVND(Number(s.cod_amount) || 0)}</strong></span>
                    <div className="flex items-center gap-2">
                      {s.status === "ASSIGNED" && (
                        <ButtonCommon size="sm" variant="secondary" disabled={isStartingDelivery} onClick={() => startDelivery(s.id)}>
                          {LABELS.staff.ACTION_START_DELIVERY}
                        </ButtonCommon>
                      )}
                      {(s.status === "ASSIGNED" || s.status === "SHIPPING") &&
                        (s.replacement ? (
                          <ButtonCommon size="sm" variant="primary" onClick={() => setReplaceTarget(s)}>
                            {LABELS.staff.ACTION_REPLACE}
                          </ButtonCommon>
                        ) : s.return_assets?.length ? (
                          <ButtonCommon size="sm" variant="primary" onClick={() => setRecallTarget(s)}>
                            {LABELS.staff.ACTION_RECALL}
                          </ButtonCommon>
                        ) : s.handover_assets?.length ? (
                          <>
                            <ButtonCommon size="sm" variant="outline" className="text-red-600" onClick={() => setFailedTarget(s)}>
                              {LABELS.staff.ACTION_FAILED}
                            </ButtonCommon>
                            <ButtonCommon size="sm" variant="primary" onClick={() => setHandoverTarget(s)}>
                              {LABELS.staff.ACTION_HANDOVER}
                            </ButtonCommon>
                          </>
                        ) : (
                          <ButtonCommon size="sm" variant="primary" onClick={() => setPodTarget(s)}>
                            {LABELS.staff.ACTION_SUBMIT_POD}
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
                    {t.status === "SCHEDULED" && (
                      <ButtonCommon size="sm" variant="secondary" disabled={isStartingCare} onClick={() => startMaintenance(t.id)}>
                        {LABELS.staff.ACTION_START_CARE}
                      </ButtonCommon>
                    )}
                    {(t.status === "SCHEDULED" || t.status === "IN_PROGRESS") && (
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
