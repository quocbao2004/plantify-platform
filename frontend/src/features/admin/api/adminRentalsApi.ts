import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type {
  AdminRentalOrder,
  AdminRentalOrderDetail,
  AdminRentalQueryParams,
  AssetChoices,
  DeliverySlot,
} from "../types";

const ORDERS = API_ENDPOINTS.RENTALS.ORDERS;

export const adminRentalsApi = {
  list: async (params: AdminRentalQueryParams) => {
    const { data } = await httpClient.get<{
      data: AdminRentalOrder[];
      pagination: { count: number };
    }>(ORDERS, { params });
    return { count: data.pagination.count, results: data.data };
  },
  get: async (id: string) =>
    (await httpClient.get<AdminRentalOrderDetail>(`${ORDERS}${id}/`)).data,
  saveSurvey: async (id: string, surveyNotes: string): Promise<void> => {
    await httpClient.patch(`${ORDERS}${id}/survey/`, { survey_notes: surveyNotes });
  },
  approve: async (id: string): Promise<void> => {
    await httpClient.post(`${ORDERS}${id}/approve/`);
  },
  assets: async (id: string) =>
    (await httpClient.get<AssetChoices>(`${ORDERS}${id}/assets/`)).data,
  assignAssets: async (
    id: string,
    payload: { assets: string[]; delivery_date: string; slot: DeliverySlot },
  ): Promise<void> => {
    await httpClient.post(`${ORDERS}${id}/assets/`, payload);
  },
  completeRefund: async (id: string, notes: string): Promise<void> => {
    await httpClient.post(`${ORDERS}${id}/refund/complete/`, { notes });
  },
  cancel: async (id: string, reason: string): Promise<void> => {
    await httpClient.post(`${ORDERS}${id}/cancel/`, { reason });
  },
};
