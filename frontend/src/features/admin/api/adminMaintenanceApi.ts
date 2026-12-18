import { httpClient } from "@/services/api";
import { API_ENDPOINTS } from "@/constants";
import { PaginatedResponse } from "@/types";
import {
  AdminMaintenanceQueryParams,
  AdminMaintenanceTask,
  AutoAssignResponse,
  UpdateAdminMaintenancePayload,
} from "../types";

interface StandardPaginated<T> {
  pagination?: { count: number; next?: string | null; previous?: string | null };
  data?: T[];
  results?: T[];
  count?: number;
  next?: string | null;
  previous?: string | null;
}

export const adminMaintenanceApi = {
  getTasks: async (
    params?: AdminMaintenanceQueryParams
  ): Promise<PaginatedResponse<AdminMaintenanceTask>> => {
    const { data } = await httpClient.get<StandardPaginated<AdminMaintenanceTask> | AdminMaintenanceTask[]>(
      API_ENDPOINTS.ADMIN.MAINTENANCE_TASKS,
      { params }
    );

    if (data && "data" in data && Array.isArray(data.data)) {
      return {
        count: data.pagination?.count ?? data.data.length,
        next: data.pagination?.next ?? null,
        previous: data.pagination?.previous ?? null,
        results: data.data,
      };
    }
    if (Array.isArray(data)) {
      return { count: data.length, next: null, previous: null, results: data };
    }
    if (data && "results" in data && Array.isArray(data.results)) {
      return {
        count: data.count ?? data.results.length,
        next: data.next ?? null,
        previous: data.previous ?? null,
        results: data.results,
      };
    }
    return { count: 0, next: null, previous: null, results: [] };
  },

  updateTask: async (
    id: string,
    payload: UpdateAdminMaintenancePayload
  ): Promise<AdminMaintenanceTask> => {
    const { data } = await httpClient.patch<AdminMaintenanceTask>(
      `${API_ENDPOINTS.ADMIN.MAINTENANCE_TASKS}${id}/`,
      payload
    );
    return data;
  },

  autoAssignTasks: async (payload?: {
    task_ids?: string[];
    horizon_days?: number;
    force?: boolean;
  }): Promise<AutoAssignResponse> => {
    const { data } = await httpClient.post<AutoAssignResponse>(
      API_ENDPOINTS.ADMIN.MAINTENANCE_AUTO_ASSIGN,
      payload ?? {}
    );
    return data;
  },

  schedulerRuns: async (): Promise<SchedulerRun[]> =>
    (await httpClient.get<{ data: SchedulerRun[] }>(API_ENDPOINTS.ADMIN.RENTAL_SCHEDULER_RUN)).data.data,

  runScheduler: async (horizonDays = 7): Promise<AutoAssignResponse> => {
    const { data } = await httpClient.post<AutoAssignResponse>(
      API_ENDPOINTS.ADMIN.RENTAL_SCHEDULER_RUN,
      { horizon_days: horizonDays }
    );
    return data;
  },
};

/** Một lượt chạy lịch hằng ngày của mảng cho thuê. */
export interface SchedulerRun {
  run_date: string;
  trigger: "SCHEDULE" | "MANUAL";
  trigger_display: string;
  started_at: string;
  finished_at: string | null;
  error: string;
}
