import { httpClient } from "@/services/api";
import { API_ENDPOINTS } from "@/constants";
import type { PlanJobPayload, ScheduleItem, TeamWeekSchedule } from "@/features/staff/types/schedule";
import { AdminStaffProfile, UpdateAdminStaffPayload } from "../types";

export const adminStaffApi = {
  getStaffList: async (params?: {
    role?: string;
    is_available?: boolean;
    search?: string;
  }): Promise<AdminStaffProfile[]> => {
    const { data } = await httpClient.get<{ data?: AdminStaffProfile[] } | AdminStaffProfile[]>(
      API_ENDPOINTS.ADMIN.STAFF,
      { params }
    );
    if (data && "data" in data && Array.isArray(data.data)) {
      return data.data;
    }
    return Array.isArray(data) ? data : [];
  },

  /** `day`: một ngày trong tuần cần xem; null là tuần này. */
  getWorkSchedule: async (day: string | null): Promise<TeamWeekSchedule> => {
    const { data } = await httpClient.get<{ data: TeamWeekSchedule }>(API_ENDPOINTS.ADMIN.WORK_SCHEDULE, {
      params: day ? { date: day } : undefined,
    });
    return data.data;
  },

  planJob: async (job: Pick<ScheduleItem, "id" | "kind">, payload: PlanJobPayload): Promise<void> => {
    await httpClient.patch(API_ENDPOINTS.ADMIN.PLAN_JOB(job.kind, job.id), payload);
  },

  autoAssignWeek: async (day: string): Promise<{ processed_count: number; assigned_count: number }> => {
    const { data } = await httpClient.post<{ processed_count: number; assigned_count: number }>(
      API_ENDPOINTS.ADMIN.WORK_SCHEDULE_AUTO_ASSIGN,
      undefined,
      { params: { date: day } }
    );
    return data;
  },

  updateStaff: async (
    id: string,
    payload: UpdateAdminStaffPayload
  ): Promise<AdminStaffProfile> => {
    const { data } = await httpClient.patch<AdminStaffProfile>(
      `${API_ENDPOINTS.ADMIN.STAFF}${id}/`,
      payload
    );
    return data;
  },
};
