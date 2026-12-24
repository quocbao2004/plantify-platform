import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type { CheckoutPayload } from "@/features/checkout/types";
import type { RefundAccount } from "@/types/refund";
import type { CreateCancelRequestPayload, CreateReturnRequestPayload, Order, UserReturnRequest } from "../types";

interface Page<T> {
  data: T[];
  pagination: { next: string | null; previous: string | null };
}

export const orderApi = {
  async list(params: { page?: number; status?: string; checkout_key?: string; payment_ref?: string }, signal?: AbortSignal) {
    const { data } = await httpClient.get<Page<Order>>(API_ENDPOINTS.ORDERS.ORDERS, { params: { ...params, mine: true }, signal });
    return data;
  },
  async checkout(payload: CheckoutPayload) {
    const { data } = await httpClient.post<Order>(API_ENDPOINTS.ORDERS.CHECKOUT, payload);
    return data;
  },
  async resumeVnpay(orderId: string) {
    const { data } = await httpClient.post<{ payment_url: string }>(API_ENDPOINTS.PAYMENTS.VNPAY + orderId + "/resume/");
    return data.payment_url;
  },
  async cancelOrder(orderId: string) {
    const { data } = await httpClient.post<Order>(API_ENDPOINTS.ORDERS.CANCEL(orderId));
    return data;
  },
  async switchToCod(orderId: string) {
    const { data } = await httpClient.post<Order>(API_ENDPOINTS.ORDERS.SWITCH_TO_COD(orderId));
    return data;
  },
  async listReturns(page: number, signal?: AbortSignal) {
    const { data } = await httpClient.get<Page<UserReturnRequest>>(API_ENDPOINTS.ORDERS.RETURNS, { params: { page, mine: true }, signal });
    return data;
  },
  async createReturn(payload: CreateReturnRequestPayload | CreateCancelRequestPayload) {
    const { data } = await httpClient.post<UserReturnRequest>(API_ENDPOINTS.ORDERS.RETURNS, payload);
    return data;
  },
  async cancelReturn(returnId: string) {
    const { data } = await httpClient.patch<UserReturnRequest>(API_ENDPOINTS.ORDERS.RETURN_DETAIL(returnId), { status: "CANCELLED" });
    return data;
  },
  async saveRefundAccount(returnId: string, account: RefundAccount) {
    const { data } = await httpClient.put<UserReturnRequest>(API_ENDPOINTS.ORDERS.REFUND_ACCOUNT(returnId), account);
    return data;
  },
  async uploadReturnProof(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const { data } = await httpClient.post<{ url: string }>(API_ENDPOINTS.ORDERS.RETURN_UPLOAD_PROOF, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data.url;
  },
};
