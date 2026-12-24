import type { RentalInvoice } from "@/features/admin/types/invoice";
import type { DeliveryHistoryEntry } from "@/components/common/DeliveryHistory";

export type RentalOrderStatus =
  | "PENDING"
  | "APPROVED"
  | "CONTRACT_SIGNED"
  | "PAID"
  | "PREPARED"
  | "HANDOVER"
  | "ACTIVE"
  | "COMPLETED"
  | "CANCELLED";
export type RentalPaymentPlan = "PREPAID" | "MONTHLY";
export type RentalCustomerType = "PERSON" | "COMPANY";

export interface ContractDocument {
  body_html: string;
  header_html: string;
  footer_html: string;
  repeat_header: boolean;
  repeat_footer: boolean;
}

/** Hợp đồng đã lưu; `version` đổi mỗi khi nội dung in ra đổi. */
export interface SavedContractDocument extends ContractDocument {
  version: string;
}

export interface RentalQuotePayload {
  items: { plant_detail: string; quantity: number }[];
  start_date: string;
  end_date: string;
  payment_plan: RentalPaymentPlan;
  delivery_district?: string;
}

export interface RentalQuote {
  items: {
    plant_detail: string;
    name: string;
    size: string;
    quantity: number;
    available_quantity: number;
    rental_price: string;
    monthly_amount: string;
  }[];
  /** Ví dụ "2 tháng 5 ngày". */
  term: string;
  discount_percent: number;
  discount_amount: string;
  monthly_amount: string;
  total_rental_amount: string;
  deposit_amount: string;
  delivery_fee: string;
  first_period_amount: string;
  first_payment_amount: string;
}

export interface RentalRequestPayload extends RentalQuotePayload {
  customer_type: RentalCustomerType;
  lessee_name: string;
  id_number: string;
  representative: string;
  position: string;
  email: string;
  recipient_name: string;
  recipient_phone: string;
  delivery_address: string;
  delivery_district: string;
  notes: string;
}

export interface RentalRequestPreview extends ContractDocument {
  total_rental_amount: string;
  deposit_amount: string;
}

export interface SubmitRentalRequestPayload extends RentalRequestPayload {
  total_rental_amount: string;
  deposit_amount: string;
}

export interface CustomerRentalContract {
  id: string;
  contract_code: string;
  status: "DRAFT" | "ACTIVE" | "SETTLING" | "COMPLETED" | "TERMINATED";
  /** Hạn khách ký, trống với hợp đồng cũ. */
  sign_deadline: string | null;
  signed_date: string | null;
  /** BR-13: khách nợ tiền thuê quá 7 ngày thì tạm ngừng chăm sóc. */
  care_suspended_at?: string | null;
  /** BR-13: nợ quá 15 ngày, hợp đồng chấm dứt và cây được thu hồi. */
  terminated_for_debt_at?: string | null;
  /** Hóa đơn kỳ 2 trở đi khi trả theo tháng; rỗng khi trả trước. */
  invoices?: RentalInvoice[];
}

/** Lần thanh toán đầu sau khi ký: cọc, tiền thuê kỳ đầu (hoặc cả kỳ) và phí giao. */
export interface FirstPayment {
  deposit: string;
  rent: string;
  delivery_fee: string;
  total: string;
  /** Trạng thái giao dịch VNPay gần nhất, `null` khi khách chưa bấm thanh toán. */
  status: "PENDING" | "SUCCESS" | "FAILED" | "CANCELLED" | null;
  /** Còn phiên VNPay chưa xong. */
  in_progress: boolean;
  paid_at: string | null;
  can_pay: boolean;
  /** Còn hạn trả lần đầu nên chọn được trả tiền mặt khi nhận cây. */
  can_choose_cod: boolean;
  method: "VNPAY" | "CASH" | null;
  /** Khách đã chọn trả tiền mặt khi nhận cây (COD). */
  cod: boolean;
}

/** Lịch giao cây sau khi kho đã chọn cây cho đơn. */
export interface RentalDelivery {
  ship_code: string;
  status: string;
  status_display: string;
  scheduled_date: string;
  slot: "MORNING" | "AFTERNOON" | "";
  slot_display: string;
  staff_name: string;
  staff_phone: string;
  /** Phí giao lại thu khi bàn giao, "0.00" nếu không có. */
  fee: string;
}

export interface RentalRefund {
  refund_code: string;
  amount: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";
  status_display: string;
  created_at: string;
  processed_at: string | null;
  notes: string;
}

export interface RentalHandover {
  id: string;
  status: "PENDING" | "CONFIRMED" | "REJECTED";
  created_at: string;
  items: { asset: string; asset_code: string; plant_name: string; size: string; health: string; photo: string }[];
  notes: string;
  staff_name: string;
  responded_at: string | null;
  reject_reason: string;
}

export interface RentalTerm {
  months: number | null;
  start_date: string;
  end_date: string;
  amount: string;
}

export interface CustomerRentalOrder {
  id: string;
  order_code: string;
  status: RentalOrderStatus;
  start_date: string;
  end_date: string;
  total_rental_amount: string;
  deposit_amount: string;
  payment_plan: RentalPaymentPlan | "";
  payment_plan_display: string;
  delivery_address: string;
  recipient_name: string;
  recipient_phone: string;
  notes: string;
  cancel_reason: string;
  details: {
    id: string;
    plant_name: string;
    plant_size: string;
    image: string | null;
    quantity: number;
    rental_price: string;
    total_price: string;
  }[];
  contract: CustomerRentalContract | null;
  /** Hạn thanh toán lần đầu, có sau khi khách ký. */
  payment_deadline: string | null;
  first_payment: FirstPayment | null;
  delivery: RentalDelivery | null;
  delivery_history?: DeliveryHistoryEntry[];
  handover: RentalHandover | null;
  /** Từng kỳ thuê khi đã gia hạn (kỳ đầu có months = null); chưa gia hạn thì rỗng. */
  terms: RentalTerm[];
  failed_deliveries: number;
  last_failure_reason: string;
  refund: RentalRefund | null;
  created_at: string;
}

