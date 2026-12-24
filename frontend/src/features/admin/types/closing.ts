import type { RefundStatus } from "@/types/refund";
import type { RentalBuyout } from "./buyout";
export type ReturnCondition = "GOOD" | "NEEDS_CARE" | "DAMAGED" | "MISSING";
export type ReturnStatus = "PENDING" | "CONFIRMED" | "DISPUTED" | "RESOLVED";
export type SettlementStatus = "REFUNDING" | "AWAITING_PAYMENT" | "COMPLETED";

export interface ReturnItem {
  asset: string;
  asset_code: string;
  plant_name: string;
  size: string;
  condition: ReturnCondition;
  condition_display: string;
  photo: string;
  notes: string;
}

/** Biên bản thu hồi: nhân viên ghi tình trạng từng cây, khách xác nhận trên web (48 giờ tự chốt). */
export interface RentalReturnRecord {
  id: string;
  items: ReturnItem[];
  notes: string;
  status: ReturnStatus;
  status_display: string;
  confirm_deadline: string;
  responded_at: string | null;
  auto_confirmed: boolean;
  dispute_reason: string;
  dispute_response: string;
  resolved_at: string | null;
  created_by_name: string;
  created_at: string;
}

export interface CompensationLine {
  asset_code: string;
  plant_name: string;
  severity: string;
  amount: string;
}

/** Phiếu quyết toán cọc: hoàn lại = cọc − nợ thuê − bồi thường − phí. */
export interface DepositSettlement {
  id: string;
  deposit_amount: string;
  rent_owed: string;
  /** Tiền mua lại cây khách chọn cấn trừ vào cọc (BR-22). */
  buyout_amount?: string;
  compensation_amount: string;
  fee_amount: string;
  refund_amount: string;
  amount_due: string;
  compensation_lines: CompensationLine[];
  status: SettlementStatus;
  status_display: string;
  refund_due_date: string | null;
  payment_due_date: string | null;
  notes: string;
  refund_code: string;
  refund_status: "" | RefundStatus;
  refund_status_display: string;
  refund_message: string;
  refund_method: "" | "VNPAY" | "BANK_TRANSFER";
  refund_method_display: string;
  refund_processed_at: string | null;
  refund_receipt: string;
  refund_notes: string;
  /** Tài khoản khách khai để nhận hoàn cọc khi VNPay không hoàn được. */
  refund_bank_name?: string;
  refund_account_number?: string;
  refund_account_holder?: string;
  refund_account_updated_at?: string | null;
  completed_at: string | null;
  created_at: string;
}

/** Chuyến nhân viên tới lấy cây khi hết hạn; có trước biên bản thu hồi. */
export interface RecallTrip {
  scheduled_date: string | null;
  status: string;
  status_display: string;
  staff_name: string;
}

export interface ContractClosing {
  /** Chỉ API của khách trả về. */
  recall?: RecallTrip | null;
  return_record: RentalReturnRecord | null;
  settlement: DepositSettlement | null;
}

/** Một hợp đồng đã thu hồi cây, trên trang quản lý quyết toán. */
export interface AdminClosing extends ContractClosing {
  id: string;
  contract_code: string;
  order_code: string;
  customer_name: string;
  customer_phone: string;
  end_date: string;
  status: string;
  status_display: string;
  deposit_amount: string;
  blockers: string[];
  /** Cây khách đã mua lại: không thu hồi. */
  buyouts?: RentalBuyout[];
}
