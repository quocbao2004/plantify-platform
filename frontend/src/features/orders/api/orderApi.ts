import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type { CheckoutPayload } from "@/features/checkout/types";
import type {
  CreateReturnRequestPayload,
  Order,
  UserReturnRequest,
} from "../types";

interface OrderPage {
  data: Order[];
  pagination: { next: string | null; previous: string | null };
}

interface ReturnPage {
  data?: UserReturnRequest[];
  results?: UserReturnRequest[];
  pagination?: { count: number; next: string | null; previous: string | null };
}

export const orderApi = {
  async list(
    params: {
      page?: number;
      status?: string;
      checkout_key?: string;
      payment_ref?: string;
    },
    signal?: AbortSignal
  ) {
    const { data } = await httpClient.get<OrderPage>(API_ENDPOINTS.ORDERS.ORDERS, {
      params: { ...params, mine: true },
      signal,
    });
    return data;
  },

  async checkout(payload: CheckoutPayload) {
    const { data } = await httpClient.post<Order>(
      API_ENDPOINTS.ORDERS.CHECKOUT,
      payload
    );
    return data;
  },

  async resumeVnpay(orderId: string) {
    const { data } = await httpClient.post<{ payment_url: string }>(
      API_ENDPOINTS.PAYMENTS.VNPAY + orderId + "/resume/"
    );
    return data.payment_url;
  },

  async cancelOrder(orderId: string) {
    const { data } = await httpClient.post<Order>(
      API_ENDPOINTS.ORDERS.CANCEL(orderId)
    );
    return data;
  },

  async listReturns(signal?: AbortSignal): Promise<UserReturnRequest[]> {
    const { data } = await httpClient.get<ReturnPage | UserReturnRequest[]>(
      API_ENDPOINTS.ORDERS.RETURNS,
      { signal }
    );
    if (Array.isArray(data)) return data;
    if (data?.data && Array.isArray(data.data)) return data.data;
    if (data?.results && Array.isArray(data.results)) return data.results;
    return [];
  },

  async createReturn(payload: CreateReturnRequestPayload) {
    const { data } = await httpClient.post<UserReturnRequest>(
      API_ENDPOINTS.ORDERS.RETURNS,
      payload
    );
    return data;
  },

  async cancelReturn(returnId: string) {
    const { data } = await httpClient.patch<UserReturnRequest>(
      API_ENDPOINTS.ORDERS.RETURN_DETAIL(returnId),
      { status: "CANCELLED" }
    );
    return data;
  },

  async uploadReturnProof(file: File): Promise<string> {
    const formData = new FormData();
    formData.append("file", file);
    const { data } = await httpClient.post<{ url: string }>(
      API_ENDPOINTS.ORDERS.RETURN_UPLOAD_PROOF,
      formData,
      { headers: { "Content-Type": "multipart/form-data" } }
    );
    return data.url;
  },
};
