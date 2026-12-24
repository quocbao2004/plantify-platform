import type { AdminRentalOrder } from "../types";
import { nowDate } from "@/utils/clock";

/** Ai đang phải làm bước kế tiếp của đơn thuê. */
export type NextStepActor = "admin" | "customer" | "staff" | "system" | "done";

/** Việc quản lý làm được ngay trong cửa sổ chi tiết đơn. */
export type NextStepAction = "approve" | "assign" | "contract" | "create_contract" | "refund" | "shipping";

export type NextStepKey =
  | "REVIEW"
  | "SURVEY"
  | "CREATE_CONTRACT"
  | "WAIT_SIGN"
  | "WAIT_PAYMENT"
  | "ASSIGN_PLANTS"
  | "REDELIVER"
  | "ASSIGN_STAFF"
  | "WAIT_DELIVERY"
  | "DELIVERING"
  | "WAIT_HANDOVER"
  | "RENTING"
  | "RECALL"
  | "REFUND"
  | "COMPLETED"
  | "CANCELLED";

export interface NextStep {
  key: NextStepKey;
  actor: NextStepActor;
  action?: NextStepAction;
  /** Hạn của bước này (ISO), nếu có: quá hạn thì hệ thống tự xử lý. */
  deadline?: string | null;
  /** Ngày hẹn giao (yyyy-mm-dd) khi đang chờ giao. */
  date?: string | null;
}

/** Các chặng của một đơn thuê, dùng cho thanh tiến trình. */
export const RENTAL_STAGES = ["review", "sign", "pay", "deliver", "handover", "renting", "finish"] as const;
export type RentalStage = (typeof RENTAL_STAGES)[number];

const STAGE_OF_STATUS: Record<AdminRentalOrder["status"], RentalStage> = {
  PENDING: "review",
  APPROVED: "sign",
  CONTRACT_SIGNED: "pay",
  PAID: "deliver",
  PREPARED: "deliver",
  HANDOVER: "handover",
  ACTIVE: "renting",
  COMPLETED: "finish",
  CANCELLED: "finish",
};

export function rentalStage(order: Pick<AdminRentalOrder, "status">): RentalStage {
  return STAGE_OF_STATUS[order.status];
}

function todayKey(): string {
  return nowDate().toLocaleDateString("sv-SE");
}

/**
 * Bước kế tiếp của đơn thuê theo góc nhìn quản lý: ai cần làm gì, hạn tới khi nào.
 * Khớp với các ràng buộc ở máy chủ (ví dụ chỉ gán cây khi đã thanh toán, đổi cây khi vận đơn chưa rời kho).
 */
export function rentalNextStep(order: AdminRentalOrder): NextStep {
  const { contract, delivery } = order;
  switch (order.status) {
    case "PENDING":
      return order.needs_survey && !order.survey_notes.trim()
        ? { key: "SURVEY", actor: "admin", action: "approve" }
        : { key: "REVIEW", actor: "admin", action: "approve" };
    case "APPROVED":
      return contract
        ? { key: "WAIT_SIGN", actor: "customer", action: "contract", deadline: contract.sign_deadline }
        : { key: "CREATE_CONTRACT", actor: "admin", action: "create_contract" };
    case "CONTRACT_SIGNED":
      return { key: "WAIT_PAYMENT", actor: "customer", deadline: order.payment_deadline };
    case "PAID":
      return { key: "ASSIGN_PLANTS", actor: "admin", action: "assign" };
    case "PREPARED":
      // Giao không thành hoặc khách không nhận: vận đơn cũ đã hủy, phải hẹn chuyến mới.
      if (!delivery) return { key: "REDELIVER", actor: "admin", action: "assign" };
      if (delivery.status === "PENDING") return { key: "ASSIGN_STAFF", actor: "admin", action: "shipping" };
      if (delivery.status === "SHIPPING") return { key: "DELIVERING", actor: "staff" };
      return { key: "WAIT_DELIVERY", actor: "staff", date: delivery.scheduled_date };
    case "HANDOVER":
      return { key: "WAIT_HANDOVER", actor: "customer" };
    case "ACTIVE":
      return order.end_date && order.end_date.slice(0, 10) < todayKey()
        ? { key: "RECALL", actor: "staff" }
        : { key: "RENTING", actor: "system" };
    case "COMPLETED":
      return { key: "COMPLETED", actor: "done" };
    case "CANCELLED":
      return order.refund?.status === "PENDING"
        ? { key: "REFUND", actor: "admin", action: "refund" }
        : { key: "CANCELLED", actor: "done" };
  }
}
