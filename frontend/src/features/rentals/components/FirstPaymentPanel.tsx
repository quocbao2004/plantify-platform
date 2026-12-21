import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Banknote, CreditCard } from "lucide-react";
import { ButtonCommon, ModalCommon } from "@/components/common";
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

  const queryClient = useQueryClient();
  const [confirmingCod, setConfirmingCod] = useState(false);
  const chooseCod = useMutation({
    mutationFn: rentalsApi.chooseCod,
    onSuccess: () => {
      setConfirmingCod(false);
      void queryClient.invalidateQueries({ queryKey: ["user-rentals"] });
    },
    meta: { silentError: true },
  });

  const paid = order.status !== "CONTRACT_SIGNED";
  // Chọn COD: đơn đi tiếp như đã trả, nhưng tiền thu lúc giao cây.
  const codPending = paid && payment.cod && payment.status === "PENDING";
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
        codPending
          ? "border-sky-200 bg-sky-50/60"
          : paid
            ? "border-emerald-200 bg-emerald-50/60"
            : "border-amber-200 bg-amber-50/60"
      }`}
    >
      <p className={`text-sm font-medium ${codPending ? "text-sky-800" : paid ? "text-emerald-800" : "text-amber-800"}`}>
        {codPending
          ? T.PAY_COD_CHOSEN
          : paid && payment.cod && payment.paid_at
            ? T.PAY_COD_PAID(formatDateTime(payment.paid_at))
          : paid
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
          <dt className="font-semibold text-surface-900">{codPending ? T.PAY_COD_TOTAL : paid ? T.PAY_TOTAL_PAID : T.PAY_TOTAL}</dt>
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
          {(pay.error || chooseCod.error) && (
            <p role="alert" className="text-xs text-rose-600">
              {getApiErrorMessage(pay.error ?? chooseCod.error)}
            </p>
          )}
          {!payment.can_pay && timeLeft && <p className="text-xs text-surface-600">{T.PAY_UNAVAILABLE}</p>}
          {payment.can_pay || payment.can_choose_cod ? (
            <div className="flex flex-wrap justify-end gap-2">
              {payment.can_choose_cod ? (
                <ButtonCommon size="sm" variant="outline" onClick={() => setConfirmingCod(true)}>
                  <Banknote className="h-3.5 w-3.5" />
                  {T.PAY_COD}
                </ButtonCommon>
              ) : null}
              {payment.can_pay ? (
                <ButtonCommon size="sm" isLoading={pay.isPending} onClick={() => pay.mutate(order.id)}>
                  <CreditCard className="h-3.5 w-3.5" />
                  {T.PAY_VNPAY}
                </ButtonCommon>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      <ModalCommon open={confirmingCod} onClose={() => setConfirmingCod(false)} title={T.PAY_COD_TITLE} className="max-w-md">
        <div className="space-y-4 text-sm">
          <p className="text-surface-600">{T.PAY_COD_CONFIRM_HELP(formatCurrencyVND(Number(payment.total)))}</p>
          <div className="flex justify-end gap-2">
            <ButtonCommon variant="outline" size="sm" disabled={chooseCod.isPending} onClick={() => setConfirmingCod(false)}>
              {T.PAY_COD_BACK}
            </ButtonCommon>
            <ButtonCommon size="sm" isLoading={chooseCod.isPending} onClick={() => chooseCod.mutate(order.id)}>
              {T.PAY_COD_CONFIRM}
            </ButtonCommon>
          </div>
        </div>
      </ModalCommon>
    </section>
  );
}
