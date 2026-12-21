import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { LABELS } from "@/constants/labels";
import type { CustomerRentalOrder, RentalCustomerType, RentalOrderStatus, RentalPaymentPlan } from "../types";

const T = LABELS.rentals;

export const RENTAL_REQUEST_PATH = "/rentals/new";
export const RENTAL_ORDERS_PATH = "/orders?tab=RENTALS";

/** Thời hạn thuê, tính cả ngày bắt đầu và kết thúc, khớp với máy chủ. */
export const MIN_RENTAL_DAYS = 7;
export const MAX_RENTAL_MONTHS = 36;

export const PAYMENT_PLAN_OPTIONS: readonly { value: RentalPaymentPlan; label: string }[] = [
  { value: "MONTHLY", label: T.PLAN_MONTHLY },
  { value: "PREPAID", label: T.PLAN_PREPAID },
];

export const CUSTOMER_TYPE_OPTIONS: readonly { value: RentalCustomerType; label: string }[] = [
  { value: "PERSON", label: T.TYPE_PERSON },
  { value: "COMPANY", label: T.TYPE_COMPANY },
];

/** Khoảng ngày bắt đầu thuê tính từ hôm nay, khớp với máy chủ. */
export const RENTAL_MIN_LEAD_DAYS = 2;
export const RENTAL_MAX_LEAD_DAYS = 90;
export const MAX_RENTAL_QUANTITY = 99;
/** Số loại cây tối đa trong một đơn thuê, khớp MAX_RENTAL_LINES ở máy chủ. */
export const MAX_RENTAL_LINES = 20;

export const TAX_CODE_PATTERN = /^\d{10}(?:-?\d{3})?$/;

const DEPOSIT_SALE_PRICE_RATE = 0.3;

/** Cọc một cây: mức cao hơn giữa 1 tháng thuê và 30% giá bán. */
export const estimateRentalDeposit = (rentalPrice: number, salePrice = 0) =>
  Math.round(Math.max(rentalPrice, salePrice * DEPOSIT_SALE_PRICE_RATE));

export const RENTAL_STATUS_CONFIG: Record<
  RentalOrderStatus,
  { label: string; variant: BadgeVariant; dotColor: string }
> = {
  PENDING: { label: T.STATUS_PENDING, variant: "warning", dotColor: "bg-amber-500" },
  APPROVED: { label: T.STATUS_APPROVED, variant: "info", dotColor: "bg-sky-500" },
  CONTRACT_SIGNED: { label: T.STATUS_CONTRACT_SIGNED, variant: "info", dotColor: "bg-blue-500" },
  PAID: { label: T.STATUS_PAID, variant: "success", dotColor: "bg-teal-500" },
  PREPARED: { label: T.STATUS_PREPARED, variant: "info", dotColor: "bg-indigo-500" },
  HANDOVER: { label: T.STATUS_HANDOVER, variant: "warning", dotColor: "bg-amber-500" },
  ACTIVE: { label: T.STATUS_ACTIVE, variant: "success", dotColor: "bg-emerald-500" },
  COMPLETED: { label: T.STATUS_COMPLETED, variant: "neutral", dotColor: "bg-surface-400" },
  CANCELLED: { label: T.STATUS_CANCELLED, variant: "error", dotColor: "bg-rose-500" },
};

/** Nhãn trạng thái theo đơn: chọn COD thì "đã chốt" chứ chưa phải "đã thanh toán". */
export const rentalStatusOf = (order: Pick<CustomerRentalOrder, "status" | "first_payment">) =>
  order.status === "PAID" && order.first_payment?.cod && order.first_payment.status === "PENDING"
    ? { ...RENTAL_STATUS_CONFIG.PAID, label: T.STATUS_PAID_COD, variant: "info" as const, dotColor: "bg-sky-500" }
    : RENTAL_STATUS_CONFIG[order.status];

