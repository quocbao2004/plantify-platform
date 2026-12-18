import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type { AdminRentalInvoice } from "../types/invoice";

const URL = API_ENDPOINTS.RENTALS.INVOICES;

export type ManualPaymentMethod = "BANK_TRANSFER" | "CASH";

export const adminInvoicesApi = {
  list: async (status: string) =>
    (await httpClient.get<{ data: AdminRentalInvoice[] }>(URL, { params: { status: status || undefined } })).data.data,
  recordPayment: async ({ id, method, note }: { id: string; method: ManualPaymentMethod; note: string }) =>
    (await httpClient.post<{ data: AdminRentalInvoice }>(`${URL}${id}/record-payment/`, { method, note })).data.data,
};
