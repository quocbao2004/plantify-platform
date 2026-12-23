import type { CustomerRentalOrder } from "@/features/rentals/types";

export const CUSTOMER_STAGES = ["request", "sign", "pay", "deliver", "handover", "renting", "finish"] as const;
export type CustomerStage = (typeof CUSTOMER_STAGES)[number];

const STAGE: Record<CustomerRentalOrder["status"], CustomerStage> = {
  PENDING: "request",
  APPROVED: "sign",
  CONTRACT_SIGNED: "pay",
  PAID: "deliver",
  PREPARED: "deliver",
  HANDOVER: "handover",
  ACTIVE: "renting",
  COMPLETED: "finish",
  CANCELLED: "finish",
};

export const customerStage = (order: Pick<CustomerRentalOrder, "status">) => STAGE[order.status];

export type CustomerStepKey =
  | "WAIT_REVIEW"
  | "SIGN"
  | "PAY"
  | "PREPARING"
  | "DELIVERY"
  | "CONFIRM_HANDOVER"
  | "RENTING"
  | "SETTLING"
  | "COMPLETED"
  | "CANCELLED";

export interface CustomerStep {
  key: CustomerStepKey;
  /** `you`: khách phải làm; `shop`: cửa hàng đang làm; `done`: hết việc. */
  actor: "you" | "shop" | "done";
  /** Tab của trang chi tiết nơi làm bước này. */
  tab: string;
  deadline?: string | null;
}

/** Bước kế tiếp của một đơn thuê theo góc nhìn khách. */
export function customerNextStep(order: CustomerRentalOrder): CustomerStep {
  const { contract } = order;
  switch (order.status) {
    case "PENDING":
      return { key: "WAIT_REVIEW", actor: "shop", tab: "overview" };
    case "APPROVED":
      return contract?.status === "DRAFT"
        ? { key: "SIGN", actor: "you", tab: "contract", deadline: contract.sign_deadline }
        : { key: "WAIT_REVIEW", actor: "shop", tab: "overview" };
    case "CONTRACT_SIGNED":
      return { key: "PAY", actor: "you", tab: "overview", deadline: order.payment_deadline };
    case "PAID":
      return { key: "PREPARING", actor: "shop", tab: "overview" };
    case "PREPARED":
      return order.delivery
        ? { key: "DELIVERY", actor: "shop", tab: "overview" }
        : { key: "PREPARING", actor: "shop", tab: "overview" };
    case "HANDOVER":
      return { key: "CONFIRM_HANDOVER", actor: "you", tab: "overview" };
    case "ACTIVE":
      return contract?.status === "SETTLING"
        ? { key: "SETTLING", actor: "you", tab: "overview" }
        : { key: "RENTING", actor: "done", tab: "care" };
    case "COMPLETED":
      return { key: "COMPLETED", actor: "done", tab: "overview" };
    case "CANCELLED":
      return { key: "CANCELLED", actor: "done", tab: "overview" };
  }
}

/** Nhóm lọc ở trang Cây đang thuê. */
export const RENTAL_FILTERS = {
  ACTIVE: "ACTIVE",
  PROGRESS: "PENDING,APPROVED,CONTRACT_SIGNED,PAID,PREPARED,HANDOVER",
  ENDED: "COMPLETED,CANCELLED",
  ALL: "",
} as const;
export type RentalFilter = keyof typeof RENTAL_FILTERS;
