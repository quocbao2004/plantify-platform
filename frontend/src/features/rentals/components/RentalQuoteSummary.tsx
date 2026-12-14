import { LABELS } from "@/constants/labels";
import { formatCurrencyVND } from "@/utils";
import type { RentalQuote } from "../types";

const T = LABELS.rentals;

interface RentalQuoteSummaryProps {
  quote: RentalQuote;
  months: number;
  isUpdating: boolean;
}

const money = (value: string) => formatCurrencyVND(Number(value));

export function RentalQuoteSummary({ quote, months, isUpdating }: RentalQuoteSummaryProps) {
  const discount = Number(quote.monthly_amount) * months - Number(quote.total_rental_amount);
  const rows: [string, string][] = [
    [T.MONTHLY, money(quote.monthly_amount)],
    [T.TOTAL_FOR(months), money(quote.total_rental_amount)],
    [T.DEPOSIT, money(quote.deposit_amount)],
    [T.DELIVERY_FEE, Number(quote.delivery_fee) ? money(quote.delivery_fee) : T.FREE],
  ];
  // Báo giá cũ còn hiển thị trong lúc tải báo giá mới thì chưa tính được ưu đãi.
  if (discount > 0 && !isUpdating) {
    rows.splice(1, 0, [T.DISCOUNT(quote.discount_percent), `-${formatCurrencyVND(discount)}`]);
  }

  return (
    <dl className={`space-y-2 ${isUpdating ? "opacity-50" : ""}`} aria-busy={isUpdating}>
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3">
          <dt className="text-surface-600">{label}</dt>
          <dd className="shrink-0 font-medium text-surface-900">{value}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-3 border-t border-surface-200 pt-3 font-semibold">
        <dt>{T.FIRST_PAYMENT}</dt>
        <dd className="shrink-0 text-brand-dark">{money(quote.first_payment_amount)}</dd>
      </div>
    </dl>
  );
}
