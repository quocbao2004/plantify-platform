import { useMutation } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { ButtonCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { formatCurrencyVND, formatDateTime } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { rentalsApi } from "../api/rentalsApi";
import type { CustomerRentalOrder, FirstPayment } from "../types";
import { signingTimeLeft } from "../utils/signingDeadline";

const T = LABELS.rentals;

interface FirstPaymentPanelProps {
  order: CustomerRentalOrder;
  payment: FirstPayment;
}

/** Lần thanh toán đầu: cọc, tiền thuê kỳ đầu và phí giao, trả qua VNPay trong 48 giờ sau khi ký. */
export function FirstPaymentPanel({ order, payment }: FirstPaymentPanelProps) {
  const pay = useMutation({
    mutationFn: rentalsApi.pay,
    onSuccess: (url) => window.location.assign(url),
    meta: { silentError: true },
  });

  const paid = order.status !== "CONTRACT_SIGNED";
  const timeLeft =
    !paid && order.payment_deadline ? signingTimeLeft(order.payment_deadline) : undefined;
  const rows: [string, string][] = [
    [T.PAY_DEPOSIT, payment.deposit],
    [order.payment_plan === "MONTHLY" ? T.PAY_FIRST_MONTH : T.PAY_WHOLE_RENT, payment.rent],
    [T.PAY_DELIVERY, payment.delivery_fee],
  ];

  return (
    <section
      aria-label={T.PAY_TITLE}
      className={`space-y-3 rounded-xl border p-4 ${
        paid ? "border-emerald-200 bg-emerald-50/60" : "border-amber-200 bg-amber-50/60"
      }`}
    >
      <p className={`text-sm font-medium ${paid ? "text-emerald-800" : "text-amber-800"}`}>
        {paid
          ? T.PAY_DONE(payment.paid_at ? formatDateTime(payment.paid_at) : "")
          : timeLeft
            ? T.PAY_WAITING(timeLeft)
            : T.PAY_TITLE}
      </p>

      <dl className="space-y-1 text-xs text-surface-600">
        {rows.map(([label, amount]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt>{label}</dt>
            <dd className="font-medium text-surface-900">
              {Number(amount) ? formatCurrencyVND(Number(amount)) : T.PAY_FREE}
            </dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-surface-200 pt-1.5 text-sm">
          <dt className="font-semibold text-surface-900">{paid ? T.PAY_TOTAL_PAID : T.PAY_TOTAL}</dt>
          <dd className="font-bold text-brand">{formatCurrencyVND(Number(payment.total))}</dd>
        </div>
      </dl>

      {!paid && (
        <>
          {payment.status === "PENDING" && payment.in_progress && (
            <p className="text-xs text-surface-600">{T.PAY_IN_PROGRESS}</p>
          )}
          {(payment.status === "FAILED" || payment.status === "CANCELLED") && (
            <p className="text-xs text-rose-600">{T.PAY_NOT_COMPLETED}</p>
          )}
          {pay.error && (
            <p role="alert" className="text-xs text-rose-600">
              {getApiErrorMessage(pay.error)}
            </p>
          )}
          {payment.can_pay ? (
            <div className="flex justify-end">
              <ButtonCommon size="sm" isLoading={pay.isPending} onClick={() => pay.mutate(order.id)}>
                <CreditCard className="h-3.5 w-3.5" />
                {T.PAY_VNPAY}
              </ButtonCommon>
            </div>
          ) : (
            timeLeft && <p className="text-xs text-surface-600">{T.PAY_UNAVAILABLE}</p>
          )}
        </>
      )}
    </section>
  );
}
