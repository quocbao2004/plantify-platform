export type ExtensionStatus = "PENDING" | "APPROVED" | "PAID" | "REJECTED" | "EXPIRED";

export interface RentalExtension {
  id: string;
  contract: string;
  contract_code: string;
  customer_name: string;
  customer_phone: string;
  months: number;
  previous_end_date: string;
  start_date: string | null;
  new_end_date: string;
  amount: string;
  customer_note: string;
  status: ExtensionStatus;
  status_display: string;
  reviewed_at: string | null;
  reject_reason: string;
  paid_at: string | null;
  created_at: string;
}

export interface ContractExtensions {
  end_date: string;
  earliest_start_date: string;
  request_deadline: string;
  options: { months: number; amount: string }[];
  data: RentalExtension[];
}
