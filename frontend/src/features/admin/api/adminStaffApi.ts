import { httpClient } from "@/services/api";
import { API_ENDPOINTS } from "@/constants";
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
