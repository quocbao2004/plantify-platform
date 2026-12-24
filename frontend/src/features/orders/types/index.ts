import type { RefundInfo } from "@/types/refund";
import { BaseEntity } from "@/types";
import type { DeliveryHistoryEntry } from "@/components/common/DeliveryHistory";

export type OrderStatus = "PENDING" | "PAID" | "PROCESSING" | "DELIVERING" | "COMPLETED" | "CANCELLED";

export interface OrderItem extends BaseEntity {
  plant_name: string;
  plant_size?: string;
  primary_image?: string | null;
  plant_detail_info: { size: string };
  quantity: number;
  unit_price: string;
  total_price: string;
}

export interface Order extends BaseEntity {
  order_code: string;
  status: OrderStatus;
  shipping_fee: string;
  total_amount: string;
  recipient_name: string;
  recipient_phone: string;
  shipping_address: string;
  shipper_name?: string;
  shipper_phone?: string;
  delivery_history?: DeliveryHistoryEntry[];
  notes: string;
  details: OrderItem[];
  payment?: {
    method: string;
    status: "PENDING" | "SUCCESS" | "FAILED" | "CANCELLED";
    can_resume: boolean;
    can_switch_to_cod?: boolean;
    expired: boolean;
  } | null;
  payment_url?: string;
  can_request_cancel?: boolean;
  /** Yêu cầu hủy đơn mới nhất, null nếu khách chưa gửi hoặc đã rút lại. */
  cancel_request?: {
    id: string;
    status: ReturnRequestStatus;
    refund_amount: string;
    admin_notes: string;
    refund?: RefundInfo | null;
  } | null;
}

export type ReturnRequestType = "EXCHANGE" | "REFUND" | "CARE_SUPPORT";

export type CancelRequestReason = "CHANGED_MIND" | "ORDERED_WRONG" | "WAITED_TOO_LONG" | "OTHER";

export interface CreateCancelRequestPayload {
  order: string;
  request_type: "CANCEL_ORDER";
  reason: CancelRequestReason;
  customer_notes: string;
}

export type ReturnRequestReason =
  | "DAMAGED_TRANSIT"
  | "WRONG_ITEM"
  | "DISEASE_14D"
  | "NOT_AS_DESCRIBED"
  | "OTHER";

export type ReturnRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "COMPLETED"
  | "CANCELLED";

export interface UserReturnRequest extends BaseEntity {
  return_code: string;
  order: string;
  order_code: string;
  order_detail: string | null;
  plant_name?: string;
  plant_sku?: string;
  plant_size?: string;
  plant_image?: string | null;
  request_type: ReturnRequestType | "CANCEL_ORDER";
  request_type_display?: string;
  reason: ReturnRequestReason | CancelRequestReason;
  reason_display?: string;
  status: ReturnRequestStatus;
  status_display?: string;
  quantity: number;
  refund_amount: string | number;
  customer_notes?: string;
  proof_images?: string[];
  admin_notes?: string;
  resolution_action?: string;
  /** Khoản hoàn của yêu cầu hủy đơn đã duyệt. */
  refund?: RefundInfo | null;
}

export interface CreateReturnRequestPayload {
  order: string;
  order_detail: string;
  request_type: ReturnRequestType;
  reason: ReturnRequestReason;
  quantity: number;
  customer_notes: string;
  proof_images: string[];
}
