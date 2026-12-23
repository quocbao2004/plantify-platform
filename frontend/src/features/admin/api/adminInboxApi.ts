import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";

export interface AdminInboxItem {
  kind: string;
  group: "RENT" | "CARE" | "BILLING" | "CLOSING";
  code: string;
  subject: string;
  deadline: string | null;
  amount: string | null;
  /** Có với việc của một đơn thuê: mở thẳng chi tiết đơn ở trang Đơn thuê. */
  order_id: string | null;
  link: string;
  urgent: boolean;
}

export interface AdminInbox {
  items: AdminInboxItem[];
  counts: Partial<Record<AdminInboxItem["group"], number>>;
  total: number;
  urgent: number;
}

export const adminInboxApi = {
  get: async (): Promise<AdminInbox> =>
    (await httpClient.get<{ data: AdminInbox }>(API_ENDPOINTS.RENTALS.ADMIN_INBOX)).data.data,
};
