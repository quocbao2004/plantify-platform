import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type { CustomerRentalOrder } from "@/features/rentals/types";

export type TodoKind =
  | "SIGN_CONTRACT"
  | "PAY_FIRST"
  | "CONFIRM_HANDOVER"
  | "CONFIRM_CARE"
  | "PAY_INVOICE"
  | "PAY_EXTENSION"
  | "PAY_BUYOUT"
  | "REVIEW_COMPENSATION"
  | "CONFIRM_RETURN"
  | "PAY_SETTLEMENT"
  | "CONFIRM_PURCHASE_DELIVERY";

/** Một việc khách cần làm; mở ở đơn `order_id`, tab `tab` của trang chi tiết đơn thuê. */
export interface AccountTodo {
  kind: TodoKind;
  order_id: string | null;
  order_code: string;
  contract_code: string;
  deadline: string | null;
  amount: string | null;
  target_id: string | null;
  tab: string;
  label: string;
}

export interface AccountSummary {
  active_rentals: number;
  plants_renting: number;
  rentals_in_progress: number;
  deposit_held: string;
  amount_due: string;
  spent_this_year: string;
  refunded_total: string;
  pending_payments: number;
  next_care_date: string | null;
}

export interface AccountOverview {
  todos: AccountTodo[];
  summary: AccountSummary;
}

export const accountApi = {
  overview: async (): Promise<AccountOverview> =>
    (await httpClient.get<{ data: AccountOverview }>(API_ENDPOINTS.RENTALS.OVERVIEW)).data.data,
  rental: async (id: string): Promise<CustomerRentalOrder> =>
    (await httpClient.get<CustomerRentalOrder>(`${API_ENDPOINTS.RENTALS.ORDERS}${id}/`)).data,
};

export type ScheduleStatus = "PAID" | "DUE" | "OVERDUE" | "UPCOMING" | "ON_DELIVERY" | "REFUND";

export interface ScheduleItem {
  kind: "FIRST" | "INVOICE" | "EXTENSION" | "DEPOSIT_REFUND";
  period: number | null;
  period_start: string | null;
  period_end: string | null;
  due_date: string | null;
  amount: string;
  status: ScheduleStatus;
  code: string;
  paid_at: string | null;
  note: string;
  breakdown?: { deposit: string; rent: string; delivery_fee: string };
}

export interface PaymentSchedule {
  items: ScheduleItem[];
  paid_total: string;
  remaining_total: string;
  payment_plan: string;
}

export const paymentScheduleApi = {
  get: async (orderId: string): Promise<PaymentSchedule> =>
    (await httpClient.get<{ data: PaymentSchedule }>(`${API_ENDPOINTS.RENTALS.ORDERS}${orderId}/payment-schedule/`)).data
      .data,
};
