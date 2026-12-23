import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";

export type PaymentHistoryEntryKind = "PAYMENT" | "REFUND";

export interface PaymentHistoryEntry {
  id: string;
  entry: PaymentHistoryEntryKind;
  code: string;
  type: string;
  type_label: string;
  status: string;
  status_label: string;
  method: string;
  method_label: string;
  amount: string;
  date: string;
  reference_kind: "ORDER" | "CONTRACT" | "";
  reference_code: string;
  note: string;
}

export interface PaymentHistoryFilters {
  type?: string;
  status?: string;
  date_from?: string;
  date_to?: string;
}

interface PaymentHistoryPage {
  data: PaymentHistoryEntry[];
  pagination: {
    count: number;
    total_pages: number;
    current_page: number;
    next: string | null;
    previous: string | null;
  };
}

export const paymentHistoryApi = {
  async list(params: PaymentHistoryFilters & { page: number }, signal?: AbortSignal) {
    const { data } = await httpClient.get<PaymentHistoryPage>(API_ENDPOINTS.PAYMENTS.HISTORY, { params, signal });
    return data;
  },
};
