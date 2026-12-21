import { LABELS } from "@/constants/labels";
import type { CustomerRentalOrder } from "@/features/rentals/types";
import { signingTimeLeft } from "@/features/rentals/utils/signingDeadline";
import { formatCurrencyVND, formatDateTime } from "@/utils";

const T = LABELS.adminRentals;

/** Tình trạng lần trả đầu (cọc + kỳ đầu + phí giao) để admin biết đang chờ khách hay đã thu. */
export function RentalPaymentStatus({ order }: { order: CustomerRentalOrder }) {
  const payment = order.first_payment;
  if (!payment) return null;
  const total = formatCurrencyVND(Number(payment.total));

  if (order.status === "CONTRACT_SIGNED") {
    if (payment.status === "PENDING" && payment.in_progress) {
      return <span className="text-xs font-medium text-sky-700">{T.PAYMENT_IN_PROGRESS(total)}</span>;
    }
    const left = order.payment_deadline ? signingTimeLeft(order.payment_deadline) : undefined;
    return (
      <span className="text-xs font-medium text-amber-700">
        {left ? T.PAYMENT_WAITING(total, left) : T.PAYMENT_OVERDUE(total)}
      </span>
    );
  }
  if (payment.cod) {
    return payment.status === "SUCCESS" ? (
      <span className="text-xs text-emerald-700">
        {T.PAYMENT_COD_COLLECTED(total, payment.paid_at ? formatDateTime(payment.paid_at) : "")}
      </span>
    ) : (
      <span className="text-xs font-medium text-sky-700">{T.PAYMENT_COD(total)}</span>
    );
  }
  if (payment.status === "SUCCESS") {
    return (
      <span className="text-xs text-emerald-700">
        {T.PAYMENT_VNPAY_DONE(total, payment.paid_at ? formatDateTime(payment.paid_at) : "")}
      </span>
    );
  }
  return null;
}
