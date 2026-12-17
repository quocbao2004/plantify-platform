import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type { AdminClosing } from "../types/closing";

const { CLOSINGS, CONTRACTS, RETURNS, SETTLEMENTS } = API_ENDPOINTS.RENTALS;

export const adminClosingsApi = {
  list: async (status: string) =>
    (await httpClient.get<{ data: AdminClosing[] }>(CLOSINGS, { params: { status } })).data.data,
  resolve: async ({ returnId, response }: { returnId: string; response: string }) =>
    (await httpClient.post<{ data: AdminClosing }>(`${RETURNS}${returnId}/resolve/`, { response })).data.data,
  settle: async ({ contractId, notes }: { contractId: string; notes: string }) =>
    (await httpClient.post<{ data: AdminClosing }>(`${CONTRACTS}${contractId}/settlement/`, { notes })).data.data,
  refundVNPay: async (settlementId: string) =>
    (await httpClient.post<{ data: AdminClosing }>(`${SETTLEMENTS}${settlementId}/refund/vnpay/`)).data.data,
  refundManually: async ({
    settlementId,
    receipt_image,
    notes,
  }: {
    settlementId: string;
    receipt_image: string;
    notes: string;
  }) =>
    (await httpClient.post<{ data: AdminClosing }>(`${SETTLEMENTS}${settlementId}/refund/manual/`, { receipt_image, notes }))
      .data.data,
};
