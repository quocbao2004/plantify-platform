export type RefundStatus = "PENDING" | "APPROVED" | "PROCESSING" | "REJECTED" | "COMPLETED";

/** Một bước hoàn tiền của admin, khớp ACTIONS trong payments/services/refunds.py. */
export type RefundAction = "vnpay" | "check" | "confirm" | "failed" | "manual";

export interface RefundAccount {
  bank_name: string;
  account_number: string;
  account_holder: string;
}

/** Khoản hoàn tiền, dùng chung cho đơn hủy và hoàn cọc. */
export interface RefundInfo extends RefundAccount {
  amount: string;
  status: RefundStatus;
  status_display: string;
  /** Vì sao chưa xong: lý do VNPay từ chối hoặc đang chờ gì. */
  message: string;
  method_display: string;
  processed_at: string | null;
  receipt_image: string;
}

export interface RefundActionInput {
  action: RefundAction;
  receipt_image?: string;
  notes?: string;
}

/** Chưa có lệnh hoàn nào đang chạy. */
export const isRefundOpen = (status?: string) => status === "PENDING" || status === "APPROVED";
