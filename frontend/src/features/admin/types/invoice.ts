export type InvoiceStatus = "SCHEDULED" | "ISSUED" | "PAID" | "CANCELLED";

/** Hóa đơn tiền thuê một kỳ khi khách trả theo tháng (BR-12). Kỳ 1 nằm trong lần thanh toán đầu. */
export interface RentalInvoice {
  id: string;
  invoice_code: string;
  period_number: number;
  period_start: string;
  period_end: string;
  amount: string;
  issue_date: string;
  due_date: string;
  status: InvoiceStatus;
  status_display: string;
  /** Số ngày quá hạn khi hóa đơn còn chờ thanh toán (BR-13). */
  days_overdue: number;
  reminder_level: number;
  paid_at: string | null;
  payment_method: string;
}

export interface AdminRentalInvoice extends RentalInvoice {
  contract_id: string;
  contract_code: string;
  customer_name: string;
  customer_phone: string;
  care_suspended_at: string | null;
  terminated_for_debt_at: string | null;
  /** Quá hạn 3 ngày: nhắc lần 2 kèm gọi điện cho khách. */
  needs_call: boolean;
  payment_note: string;
}
