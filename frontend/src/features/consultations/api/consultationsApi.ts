import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type {
  AdminConsultationRequestItem,
  AdminUpdateConsultationPayload,
  ConsultationRequestItem,
  ConsultationSummary,
  CreateConsultationPayload,
} from "../types";

export interface ConsultationPage<T> {
  success: boolean;
  data: T[];
  pagination: {
    count: number;
    total_pages: number;
    current_page: number;
    page_size: number;
    next: string | null;
    previous: string | null;
  };
}

export const consultationsApi = {
  create: async (payload: CreateConsultationPayload): Promise<ConsultationRequestItem> => {
    const response = await httpClient.post<ConsultationRequestItem>(
      API_ENDPOINTS.CONSULTATIONS.CREATE,
      payload
    );
    return response.data;
  },

  listMine: async (params?: {
    page?: number;
    status?: string;
  }): Promise<ConsultationPage<ConsultationRequestItem>> => {
    const response = await httpClient.get<ConsultationPage<ConsultationRequestItem>>(
      API_ENDPOINTS.CONSULTATIONS.MINE,
      { params }
    );
    return response.data;
  },

  cancelMine: async (id: string, reason?: string): Promise<ConsultationRequestItem> => {
    const response = await httpClient.post<ConsultationRequestItem>(
      API_ENDPOINTS.CONSULTATIONS.CANCEL(id),
      { reason: reason ?? "" }
    );
    return response.data;
  },

  adminList: async (params?: {
    page?: number;
    status?: string;
    topic?: string;
    search?: string;
  }): Promise<ConsultationPage<AdminConsultationRequestItem>> => {
    const response = await httpClient.get<ConsultationPage<AdminConsultationRequestItem>>(
      API_ENDPOINTS.ADMIN.CONSULTATIONS,
      { params }
    );
    return response.data;
  },

  adminSummary: async (): Promise<ConsultationSummary> => {
    const response = await httpClient.get<ConsultationSummary>(
      API_ENDPOINTS.ADMIN.CONSULTATIONS_SUMMARY
    );
    return response.data;
  },

  adminUpdate: async (
    id: string,
    payload: AdminUpdateConsultationPayload
  ): Promise<AdminConsultationRequestItem> => {
    const response = await httpClient.patch<AdminConsultationRequestItem>(
      API_ENDPOINTS.ADMIN.CONSULTATION_DETAIL(id),
      payload
    );
    return response.data;
  },
};
