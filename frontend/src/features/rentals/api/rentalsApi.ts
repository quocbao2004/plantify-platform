import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type {
  CustomerRentalOrder,
  RentalQuote,
  RentalQuotePayload,
  RentalRequestPayload,
  RentalRequestPreview,
  SavedContractDocument,
  SubmitRentalRequestPayload,
} from "../types";

interface Page<T> {
  data: T[];
  pagination: { next: string | null; previous: string | null };
}

const URLS = API_ENDPOINTS.RENTALS;

export const rentalsApi = {
  quote: async (payload: RentalQuotePayload, signal?: AbortSignal) =>
    (await httpClient.post<RentalQuote>(URLS.QUOTE, payload, { signal })).data,
  preview: async (payload: RentalRequestPayload) =>
    (await httpClient.post<RentalRequestPreview>(URLS.ORDER_PREVIEW, payload)).data,
  submit: async (payload: SubmitRentalRequestPayload) =>
    (await httpClient.post<CustomerRentalOrder>(URLS.ORDERS, payload)).data,
  list: async (page: number, signal?: AbortSignal) =>
    (
      await httpClient.get<Page<CustomerRentalOrder>>(URLS.ORDERS, {
        params: { page, mine: true },
        signal,
      })
    ).data,
  cancel: async ({ id, reason }: { id: string; reason?: string }) => {
    await httpClient.post(`${URLS.ORDERS}${id}/cancel/`, { reason: reason ?? "" });
  },
  getDocument: async (contractId: string) =>
    (await httpClient.get<SavedContractDocument>(`${URLS.CONTRACTS}${contractId}/document/`)).data,
  sendSigningCode: async (contractId: string, version: string) =>
    (
      await httpClient.post<{ email: string; resend_in: number }>(
        `${URLS.CONTRACTS}${contractId}/sign-code/`,
        { version },
      )
    ).data,
  confirmHandover: async (orderId: string): Promise<void> => {
    await httpClient.post(`${URLS.ORDERS}${orderId}/handover/confirm/`);
  },
  rejectHandover: async ({ id, reason }: { id: string; reason: string }): Promise<void> => {
    await httpClient.post(`${URLS.ORDERS}${id}/handover/reject/`, { reason });
  },
  pay: async (orderId: string) =>
    (await httpClient.post<{ payment_url: string }>(`${URLS.ORDERS}${orderId}/pay/`)).data.payment_url,
  sign: async (contractId: string, code: string): Promise<void> => {
    await httpClient.post(`${URLS.CONTRACTS}${contractId}/sign/`, { code });
  },
};
