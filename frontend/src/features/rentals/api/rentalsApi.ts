import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type {
  AdminMaintenanceTask,
  ContractBuyouts,
  ContractClosing,
  ContractExtensions,
  PlantDamageReport,
  RentalBuyout,
} from "@/features/admin/types";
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


export interface RefundAccountInput {
  bank_name: string;
  account_number: string;
  account_holder: string;
}

export const rentalsApi = {
  quote: async (payload: RentalQuotePayload, signal?: AbortSignal) =>
    (await httpClient.post<RentalQuote>(URLS.QUOTE, payload, { signal })).data,
  preview: async (payload: RentalRequestPayload) =>
    (await httpClient.post<RentalRequestPreview>(URLS.ORDER_PREVIEW, payload)).data,
  submit: async (payload: SubmitRentalRequestPayload) =>
    (await httpClient.post<CustomerRentalOrder>(URLS.ORDERS, payload)).data,
  /** `status` có thể là nhiều trạng thái cách nhau bởi dấu phẩy. */
  list: async (page: number, signal?: AbortSignal, status?: string) =>
    (
      await httpClient.get<Page<CustomerRentalOrder>>(URLS.ORDERS, {
        params: { page, mine: true, status__in: status || undefined },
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
  chooseCod: async (orderId: string) => {
    await httpClient.post(`${URLS.ORDERS}${orderId}/cod/`);
  },
  pay: async (orderId: string) =>
    (await httpClient.post<{ payment_url: string }>(`${URLS.ORDERS}${orderId}/pay/`)).data.payment_url,
  care: async (contractId: string) =>
    (await httpClient.get<{ data: AdminMaintenanceTask[] }>(`${URLS.CONTRACTS}${contractId}/care/`)).data.data,
  damageReports: async (contractId: string) =>
    (await httpClient.get<{ data: PlantDamageReport[] }>(`${URLS.CONTRACTS}${contractId}/damage-reports/`)).data.data,
  complainDamage: async ({ id, text }: { id: string; text: string }): Promise<void> => {
    await httpClient.post(`${URLS.DAMAGE_REPORTS}${id}/complain/`, { text });
  },
  extensions: async (contractId: string) =>
    (await httpClient.get<ContractExtensions>(`${URLS.CONTRACTS}${contractId}/extensions/`)).data,
  extensionQuote: async (contractId: string, start_date: string, end_date: string) =>
    (await httpClient.get<{ months: number; days: number; amount: string }>(
      `${URLS.CONTRACTS}${contractId}/extensions/`, { params: { start_date, end_date } },
    )).data,
  requestExtension: async ({ contractId, start_date, end_date, note }: {
    contractId: string; start_date: string; end_date: string; note: string;
  }) => {
    await httpClient.post(`${URLS.CONTRACTS}${contractId}/extensions/`, { start_date, end_date, note });
  },
  buyoutQuote: async (contractId: string) =>
    (await httpClient.get<ContractBuyouts>(`${URLS.CONTRACTS}${contractId}/buyout/`)).data,
  requestBuyout: async ({
    contractId,
    assets,
    payment_choice,
  }: {
    contractId: string;
    assets: string[];
    payment_choice: "VNPAY" | "DEPOSIT";
  }) =>
    (
      await httpClient.post<{ buyout: RentalBuyout; payment_url?: string }>(`${URLS.CONTRACTS}${contractId}/buyout/`, {
        assets,
        payment_choice,
      })
    ).data,
  payBuyout: async (buyoutId: string) =>
    (await httpClient.post<{ payment_url: string }>(`${API_ENDPOINTS.RENTALS.BUYOUTS}${buyoutId}/pay/`)).data.payment_url,
  payInvoice: async (invoiceId: string) =>
    (await httpClient.post<{ payment_url: string }>(`${API_ENDPOINTS.RENTALS.INVOICES}${invoiceId}/pay/`)).data.payment_url,
  payExtension: async (contractId: string) =>
    (await httpClient.post<{ payment_url: string }>(`${URLS.CONTRACTS}${contractId}/extensions/pay/`)).data.payment_url,
  closing: async (contractId: string) =>
    (await httpClient.get<ContractClosing>(`${URLS.CONTRACTS}${contractId}/closing/`)).data,
  confirmReturn: async (contractId: string) =>
    (await httpClient.post<ContractClosing>(`${URLS.CONTRACTS}${contractId}/return/confirm/`)).data,
  disputeReturn: async ({ contractId, reason }: { contractId: string; reason: string }) =>
    (await httpClient.post<ContractClosing>(`${URLS.CONTRACTS}${contractId}/return/dispute/`, { reason })).data,
  saveRefundAccount: async ({ contractId, ...account }: RefundAccountInput & { contractId: string }) =>
    (await httpClient.put<ContractClosing>(`${URLS.CONTRACTS}${contractId}/settlement/refund-account/`, account)).data,
  paySettlement: async (contractId: string) =>
    (await httpClient.post<{ payment_url: string }>(`${URLS.CONTRACTS}${contractId}/settlement/pay/`)).data.payment_url,
  confirmCare: async (taskId: string): Promise<void> => {
    await httpClient.post(`${URLS.MAINTENANCE_TASKS}${taskId}/confirm/`);
  },
  disputeCare: async ({ id, feedback }: { id: string; feedback: string }): Promise<void> => {
    await httpClient.post(`${URLS.MAINTENANCE_TASKS}${id}/dispute/`, { feedback });
  },
  reportIssue: async ({ contractId, description }: { contractId: string; description: string }): Promise<void> => {
    await httpClient.post(`${URLS.CONTRACTS}${contractId}/report-issue/`, { description });
  },
  sign: async (contractId: string, code: string): Promise<void> => {
    await httpClient.post(`${URLS.CONTRACTS}${contractId}/sign/`, { code });
  },
};
