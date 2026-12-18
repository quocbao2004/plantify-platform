import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";

export interface ReportAmount {
  key: string;
  label: string;
  amount: string;
}

export interface RentalReport {
  date_from: string;
  date_to: string;
  revenue_total: string;
  revenue: ReportAmount[];
  deposits: ReportAmount[];
  monthly: ({ month: string; revenue: string } & Record<string, string>)[];
  operations: Record<string, number | string>;
  top_plants: { plant_name: string; size: string; quantity: number; orders: number }[];
  contracts: {
    contract_code: string;
    order_code: string;
    customer: string;
    start_date: string;
    end_date: string;
    payment_plan: string;
    status: string;
    total_value: string;
    deposit: string;
  }[];
  overdue: {
    invoice_code: string;
    contract_code: string;
    customer: string;
    phone: string;
    due_date: string;
    days_overdue: number;
    amount: string;
  }[];
}

const ENDPOINT = API_ENDPOINTS.RENTALS.REPORTS;
const params = (from: string, to: string) => ({ from: from || undefined, to: to || undefined });

export const adminRentalReportApi = {
  get: async (from: string, to: string) =>
    (await httpClient.get<{ data: RentalReport }>(ENDPOINT, { params: params(from, to) })).data.data,
  /** Tải file Excel về máy người dùng. */
  download: async ({ from, to }: { from: string; to: string }) => {
    const response = await httpClient.get<Blob>(`${ENDPOINT}export/`, { params: params(from, to), responseType: "blob" });
    const disposition = String(response.headers?.["content-disposition"] ?? "");
    const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "bao-cao-cho-thue.xlsx";
    const link = document.createElement("a");
    link.href = URL.createObjectURL(response.data);
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  },
};
