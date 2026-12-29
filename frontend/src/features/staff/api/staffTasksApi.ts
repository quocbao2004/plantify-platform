import { httpClient } from "@/services/api";
import { API_ENDPOINTS } from "@/constants";
import { AdminMaintenanceTask, AdminShipment } from "@/features/admin/types";
import {
  CheckPlantPayload,
  CompleteCarePayload,
  RecallPayload,
  StaffMyTasksResponse,
  StaffReport,
  StaffReportPeriod,
  SubmitPODPayload,
} from "../types";
import type { WeekSchedule } from "../types/schedule";

export const staffTasksApi = {
  getMyTasks: async (status?: "OPEN" | "ALL"): Promise<StaffMyTasksResponse> => {
    const { data } = await httpClient.get<StaffMyTasksResponse>(
      API_ENDPOINTS.RENTALS.STAFF_MY_TASKS,
      { params: status ? { status } : undefined }
    );
    return data;
  },

  getMyReport: async (period: StaffReportPeriod): Promise<StaffReport | null> => {
    const { data } = await httpClient.get<{ data: StaffReport | null }>(API_ENDPOINTS.RENTALS.STAFF_MY_REPORT, {
      params: { period },
    });
    return data.data;
  },

  /** `day`: một ngày trong tuần cần xem; null là tuần này. */
  getMySchedule: async (day: string | null): Promise<WeekSchedule | null> => {
    const { data } = await httpClient.get<{ data: WeekSchedule | null }>(API_ENDPOINTS.RENTALS.STAFF_MY_SCHEDULE, {
      params: day ? { date: day } : undefined,
    });
    return data.data;
  },

  acceptShipment: async (shipmentId: string): Promise<AdminShipment> => {
    const { data } = await httpClient.post<{ data: AdminShipment }>(
      `${API_ENDPOINTS.ORDERS.SHIPMENTS}${shipmentId}/accept/`
    );
    return data.data;
  },

  startDelivery: async (shipmentId: string, early = false): Promise<AdminShipment> => {
    const { data } = await httpClient.post<{ data: AdminShipment }>(
      `${API_ENDPOINTS.ORDERS.SHIPMENTS}${shipmentId}/start/`,
      { early }
    );
    return data.data;
  },

  submitPOD: async (shipmentId: string, payload: SubmitPODPayload): Promise<AdminShipment> => {
    const { data } = await httpClient.post<{ data: AdminShipment }>(
      `${API_ENDPOINTS.ORDERS.SHIPMENTS}${shipmentId}/submit-pod/`,
      payload
    );
    return data.data;
  },

  createHandover: async (
    shipmentId: string,
    payload: { photo: string; notes: string },
  ): Promise<void> => {
    await httpClient.post(`${API_ENDPOINTS.RENTALS.SHIP_PLANTS}${shipmentId}/handover/`, payload);
  },

  recall: async (shipmentId: string, payload: RecallPayload): Promise<void> => {
    await httpClient.post(`${API_ENDPOINTS.RENTALS.SHIP_PLANTS}${shipmentId}/recall/`, payload);
  },

  failDelivery: async (shipmentId: string, payload: { reason: string; note: string; next_date?: string }): Promise<void> => {
    await httpClient.post(`${API_ENDPOINTS.RENTALS.SHIP_PLANTS}${shipmentId}/failed/`, payload);
  },

  startMaintenance: async (taskId: string): Promise<AdminMaintenanceTask> => {
    const { data } = await httpClient.post<{ data: AdminMaintenanceTask }>(
      `${API_ENDPOINTS.RENTALS.MAINTENANCE_TASKS}${taskId}/start/`
    );
    return data.data;
  },

  completeReplacement: async ({ shipmentId, photo, notes }: { shipmentId: string; photo: string; notes: string }) => {
    await httpClient.post(`${API_ENDPOINTS.RENTALS.SHIP_PLANTS}${shipmentId}/replace/`, { photo, notes });
  },

  checkPlant: async (taskId: string, payload: CheckPlantPayload): Promise<AdminMaintenanceTask> => {
    const { data } = await httpClient.post<{ data: AdminMaintenanceTask }>(
      `${API_ENDPOINTS.RENTALS.MAINTENANCE_TASKS}${taskId}/plants/`,
      payload
    );
    return data.data;
  },

  completeMaintenance: async (
    taskId: string,
    payload: CompleteCarePayload
  ): Promise<AdminMaintenanceTask> => {
    const { data } = await httpClient.post<{ data: AdminMaintenanceTask }>(
      `${API_ENDPOINTS.RENTALS.MAINTENANCE_TASKS}${taskId}/complete/`,
      payload
    );
    return data.data;
  },

  uploadImage: async (
    file: File
  ): Promise<{ url: string; relative_url?: string; filename?: string }> => {
    const formData = new FormData();
    formData.append("file", file);
    const { data } = await httpClient.post<{
      success?: boolean;
      url: string;
      relative_url?: string;
      filename?: string;
    }>(API_ENDPOINTS.CATALOG.UPLOAD_IMAGE, formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
    return data;
  },
};
