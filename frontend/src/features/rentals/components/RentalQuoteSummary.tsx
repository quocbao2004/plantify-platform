import { LABELS } from "@/constants/labels";
import { formatCurrencyVND } from "@/utils";
import type { RentalQuote } from "../types";

const T = LABELS.rentals;

interface RentalQuoteSummaryProps {
  quote: RentalQuote;
  isUpdating: boolean;
  /** Chưa chọn địa chỉ thì chưa biết phí giao, không được ghi là miễn phí. */
  hasAddress: boolean;
}

const money = (value: string) => formatCurrencyVND(Number(value));

export function RentalQuoteSummary({ quote, isUpdating, hasAddress }: RentalQuoteSummaryProps) {
  const rows: [string, string][] = [
    [T.MONTHLY, money(quote.monthly_amount)],
    [T.TOTAL_FOR(quote.term), money(quote.total_rental_amount)],
    [T.DEPOSIT, money(quote.deposit_amount)],
    [
      T.DELIVERY_FEE,
      !hasAddress
        ? T.DELIVERY_FEE_PENDING
        : Number(quote.delivery_fee)
          ? money(quote.delivery_fee)
          : T.FREE,
    ],
  ];
  // Trả theo tháng thì lần đầu chỉ trả kỳ 1 (BR-09): hiện riêng để các dòng cộng lại khớp tổng.
  if (Number(quote.first_period_amount) !== Number(quote.total_rental_amount)) {
    rows.splice(2, 0, [T.FIRST_PERIOD, money(quote.first_period_amount)]);
  }
  if (Number(quote.discount_amount) > 0) {
    rows.splice(1, 0, [T.DISCOUNT(quote.discount_percent), `-${money(quote.discount_amount)}`]);
  }

  return (
    <dl className={`space-y-2 ${isUpdating ? "opacity-50" : ""}`} aria-busy={isUpdating}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <div className="flex justify-between gap-3">
            <dt className="text-surface-600">{label}</dt>
            <dd className="shrink-0 font-medium text-surface-900">{value}</dd>
          </div>
          {/* Nhiều loại cây: tách tiền thuê mỗi tháng theo từng loại, ngay dưới dòng tổng của nó. */}
          {label === T.MONTHLY && quote.items.length > 1 ? (
            <div className="mt-1.5 space-y-1 border-l-2 border-surface-200 pl-3">
              {quote.items.map((item) => (
                <div key={item.plant_detail} className="flex justify-between gap-3 text-xs text-surface-500">
                  <dt>{T.SUMMARY_LINE(item.name, item.size, item.quantity)}</dt>
                  <dd className="shrink-0">{money(item.monthly_amount)}</dd>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ))}
      <div className="flex justify-between gap-3 border-t border-surface-200 pt-3 font-semibold">
        <dt>{hasAddress ? T.FIRST_PAYMENT : T.FIRST_PAYMENT_WITHOUT_DELIVERY}</dt>
        <dd className="shrink-0 text-brand-dark">{money(quote.first_payment_amount)}</dd>
      </div>
    </dl>
  );
}
