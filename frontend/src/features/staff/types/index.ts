import {
  AdminMaintenanceTask,
  AdminShipment,
  MaintenanceHealthStatus,
} from "@/features/admin/types";

export interface StaffMyTasksResponse {
  success: boolean;
  staff: {
    id: string | null;
    staff_code: string | null;
    is_available: boolean;
    max_daily_tasks: number;
    service_areas: string[];
  };
  summary: {
    open_shipments: number;
    pending_confirm_shipments: number;
    waiting_customer_shipments?: number;
    open_maintenance: number;
  };
  shipments: AdminShipment[];
  maintenance_tasks: AdminMaintenanceTask[];
}

export interface SubmitPODPayload {
  proof_image: string;
  cod_collected?: number;
  shipper_notes?: string;
}

export interface CompleteCarePayload {
  notes?: string;
}

export interface RecallItemPayload {
  asset: string;
  condition: "GOOD" | "NEEDS_CARE" | "DAMAGED" | "MISSING";
  photo: string;
  notes: string;
}

export interface RecallPayload {
  items: RecallItemPayload[];
  notes: string;
}

export interface CheckPlantPayload {
  code: string;
  health_status: MaintenanceHealthStatus;
  photo: string;
  notes?: string;
  damage_cause?: string;
  damage_severity?: string;
}

export type StaffReportPeriod = "today" | "7d" | "month";

export interface StaffReportRow {
  kind: "SHIPMENT" | "CARE";
  code: string;
  type: string;
  type_display: string;
  reference: string;
  customer: string;
  done_at: string;
  result: string;
  plants?: number;
  failed: boolean;
}

export interface StaffReport {
  period: StaffReportPeriod;
  start: string;
  end: string;
  summary: {
    deliveries: number;
    recalls: number;
    replacements: number;
    failed_deliveries: number;
    care_visits: number;
    plants_checked: number;
    plants_good: number;
    plants_need_care: number;
    plants_damaged: number;
  };
  rows: StaffReportRow[];
}
