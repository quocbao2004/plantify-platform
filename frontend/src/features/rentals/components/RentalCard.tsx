import { useState, type ReactNode } from "react";
import { CalendarDays, ChevronDown, FileText, PenLine, Sprout, Truck, XCircle } from "lucide-react";
import { BadgeCommon, ButtonCommon } from "@/components/common";
import { DeliveryActions } from "@/components/common/DeliveryActions";
import { DeliveryHistory } from "@/components/common/DeliveryHistory";
import { LABELS } from "@/constants/labels";
import { formatCurrencyVND, formatDateOnly, formatDateTime } from "@/utils";
import { nowDate } from "@/utils/clock";
import { rentalStatusOf } from "../constants";
import type { CustomerRentalOrder } from "../types";
import { signingTimeLeft } from "../utils/signingDeadline";
import { BuyoutPanel } from "./BuyoutPanel";
import { CarePanel } from "./CarePanel";
import { ClosingPanel } from "./ClosingPanel";
import { ExtensionPanel } from "./ExtensionPanel";
import { FirstPaymentPanel } from "./FirstPaymentPanel";
import { HandoverPanel } from "./HandoverPanel";
import { InvoicePanel } from "./InvoicePanel";
import { mediaUrl } from "@/utils/mediaUrl";

const T = LABELS.rentals;

/** Khớp với máy chủ: hủy được cho tới khi hợp đồng được xác nhận ký. */
export const canCancel = (order: CustomerRentalOrder) =>
  (order.status === "PENDING" || order.status === "APPROVED") &&
  (!order.contract || order.contract.status === "DRAFT");

/** Thời gian còn lại để ký, `undefined` khi đơn không chờ khách ký. */
export const signingTimeLeftFor = ({ status, contract }: CustomerRentalOrder) =>
  status === "APPROVED" && contract?.status === "DRAFT" && contract.sign_deadline
    ? signingTimeLeft(contract.sign_deadline)
    : undefined;

const money = (value: string | number) => formatCurrencyVND(Number(value));

interface RentalCardProps {
  order: CustomerRentalOrder;
  onCancel: () => void;
  onViewContract: () => void;
  /** Trong trang chi tiết đơn: luôn mở, không có đầu thẻ; các mục theo dõi nằm ở tab của trang. */
  embedded?: boolean;
}

export function RentalCard({ order, onCancel, onViewContract, embedded = false }: RentalCardProps) {
  // Đơn giữ ACTIVE tới khi hoàn cọc xong; lúc hợp đồng đang quyết toán thì báo đúng giai đoạn đó.
  const status =
    order.status === "ACTIVE" && order.contract?.status === "SETTLING"
      ? { label: T.STATUS_SETTLING, variant: "warning" as const, dotColor: "bg-amber-500" }
      : rentalStatusOf(order);
  const timeLeft = signingTimeLeftFor(order);
  const contract = order.contract;
  const plantCount = order.details.reduce((sum, item) => sum + item.quantity, 0);
  const monthly = order.details.reduce((sum, item) => sum + Number(item.rental_price) * item.quantity, 0);
  const inDelivery = !["HANDOVER", "ACTIVE", "COMPLETED"].includes(order.status);
  // Đơn đã xong hoặc đã hủy thu gọn sẵn; khách bấm mũi tên ở đầu thẻ để mở / đóng.
  const [expanded, setOpen] = useState(() => !["COMPLETED", "CANCELLED"].includes(order.status));
  const open = embedded || expanded;

  // Các mục theo dõi lâu dài gom vào tab để thẻ không dài lê thê.
  const tabs: { key: string; label: string; content: ReactNode }[] = [];
  if (contract?.invoices?.length) {
    tabs.push({ key: "invoices", label: T.TAB_INVOICES, content: <InvoicePanel contract={contract} /> });
  }
  if (order.status === "ACTIVE" && contract?.status === "ACTIVE") {
    tabs.push({ key: "extend", label: T.TAB_EXTEND, content: <ExtensionPanel contractId={contract.id} /> });
    if (!contract.terminated_for_debt_at) {
      tabs.push({ key: "buyout", label: T.TAB_BUYOUT, content: <BuyoutPanel contractId={contract.id} /> });
    }
    tabs.push({ key: "care", label: T.TAB_CARE, content: <CarePanel contractId={contract.id} /> });
  }
  if (order.delivery_history?.length) {
    tabs.push({
      key: "delivery",
      label: T.TAB_DELIVERY,
      content: (
        <div className="space-y-3">
          <DeliveryHistory history={order.delivery_history} />
          <DeliveryActions orderId={order.id} kind="rental" />
        </div>
      ),
    });
  }

  const info: [string, ReactNode][] = [
    ...(order.terms?.length
      ? order.terms.map((term): [string, ReactNode] => [
          term.months ? T.TERM_EXTENSION(term.months) : T.TERM_FIRST,
          <>
            {money(term.amount)}
            <span className="block text-[11px] font-normal text-surface-500">
              {formatDateOnly(term.start_date)} - {formatDateOnly(term.end_date)}
            </span>
          </>,
        ])
      : [[T.TOTAL, money(order.total_rental_amount)] as [string, ReactNode]]),
    [T.PAYMENT_PLAN, order.payment_plan_display],
    [T.DEPOSIT, money(order.deposit_amount)],
    [T.CONTRACT_CODE, contract?.contract_code ? <span className="font-mono">{contract.contract_code}</span> : ""],
    [T.DELIVERY_ADDRESS, order.delivery_address],
  ];

  return (
    <article className="overflow-hidden rounded-2xl border border-surface-200/80 bg-white shadow-2xs">
      {embedded ? null : (
      <header
        className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-surface-50/70 px-5 py-3.5 ${
          open ? "border-b border-surface-100" : ""
        }`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-mono text-sm font-bold text-brand">{order.order_code}</span>
          <span className="flex items-center gap-1.5 text-xs text-surface-600">
            <CalendarDays className="h-3.5 w-3.5 text-surface-400" aria-hidden="true" />
            {formatDateOnly(order.start_date)} - {formatDateOnly(order.end_date)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {!open ? (
            <span className="hidden text-xs text-surface-500 sm:inline">
              {T.PLANT_COUNT(plantCount)} · {T.COLLAPSED_MONTHLY(money(String(monthly)))}
            </span>
          ) : null}
          <BadgeCommon variant={status.variant} size="sm" dot dotColor={status.dotColor}>
            {status.label}
          </BadgeCommon>
          <ButtonCommon
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={open}
            aria-label={open ? T.COLLAPSE_CARD(order.order_code) : T.EXPAND_CARD(order.order_code)}
            title={open ? T.COLLAPSE : T.EXPAND}
            onClick={() => setOpen((value) => !value)}
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </ButtonCommon>
        </div>
      </header>
      )}

      {open ? (
      <div className="grid lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-4 p-5">
          {order.status === "CANCELLED" && order.cancel_reason && (
            <p className="rounded-xl border border-surface-200 bg-surface-50 p-3 text-xs text-surface-600">
              {T.CANCEL_REASON(order.cancel_reason)}
            </p>
          )}

          {timeLeft && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              {T.SIGN_WAITING(timeLeft)}
            </p>
          )}

          {order.refund && (
            <section
              aria-label={T.REFUND_TITLE}
              className="space-y-1 rounded-xl border border-sky-200 bg-sky-50/60 p-4 text-sm text-sky-900"
            >
              <p className="font-medium">{T.REFUND_AMOUNT(money(order.refund.amount))}</p>
              <p className="text-xs">
                {order.refund.status === "COMPLETED" && order.refund.processed_at
                  ? T.REFUND_DONE(formatDateTime(order.refund.processed_at))
                  : T.REFUND_PENDING}
              </p>
            </section>
          )}

          {order.status === "PREPARED" && order.failed_deliveries > 0 && !order.delivery && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              {T.DELIVERY_FAILED(order.failed_deliveries, order.last_failure_reason)}
            </p>
          )}

          {order.handover && <HandoverPanel order={order} handover={order.handover} />}

          {inDelivery && order.delivery ? (
            <section className="space-y-1 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-sm text-indigo-900">
              <p className="flex items-center gap-2 font-medium">
                <Truck className="h-4 w-4" aria-hidden="true" />
                {T.DELIVERY_BOOKED(formatDateOnly(order.delivery.scheduled_date), order.delivery.slot_display)}
              </p>
              {order.delivery.staff_name ? (
                <p className="text-xs">{T.DELIVERY_STAFF(order.delivery.staff_name, order.delivery.staff_phone)}</p>
              ) : null}
              {Number(order.delivery.fee) > 0 ? (
                <p className="text-xs font-medium">
                  {order.first_payment?.cod && order.first_payment.status === "PENDING"
                    ? T.DELIVERY_COLLECT(money(order.delivery.fee))
                    : T.REDELIVERY_FEE(money(order.delivery.fee))}
                </p>
              ) : null}
              <p className="text-xs text-indigo-700">{T.DELIVERY_CODE(order.delivery.ship_code)}</p>
            </section>
          ) : null}
          {inDelivery && !order.delivery && order.first_payment ? (
            <FirstPaymentPanel order={order} payment={order.first_payment} />
          ) : null}

          {/* Hết hạn là hiện ngay các bước thu hồi, để khách biết ngày nhân viên tới lấy cây. */}
          {contract &&
          (["SETTLING", "COMPLETED"].includes(contract.status) ||
            (contract.status === "ACTIVE" && order.end_date <= nowDate().toLocaleDateString("sv-SE"))) ? (
            <ClosingPanel contractId={contract.id} endDate={order.end_date} settling={contract.status !== "ACTIVE"} />
          ) : null}

          <section aria-label={T.PLANTS_TITLE} className="space-y-2">
            <h3 className="flex items-baseline justify-between text-xs font-semibold uppercase tracking-wide text-surface-500">
              {T.PLANTS_TITLE}
              <span className="font-normal normal-case tracking-normal">{T.PLANT_COUNT(plantCount)}</span>
            </h3>
            <ul className="divide-y divide-surface-100 rounded-xl border border-surface-200/80">
              {order.details.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    {item.image ? (
                      <img
                        src={mediaUrl(item.image)}
                        alt=""
                        className="h-11 w-11 shrink-0 rounded-lg border border-surface-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-surface-200 bg-surface-50 text-brand">
                        <Sprout className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-surface-900">{item.plant_name}</p>
                      <p className="text-xs text-surface-500">
                        {item.plant_size ? `${LABELS.orders.SIZE_PREFIX(item.plant_size)} · ` : ""}×{" "}
                        {item.quantity}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-surface-900">
                    {T.PER_MONTH(money(Number(item.rental_price) * item.quantity))}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {!embedded && tabs.length > 0 && <ManageTabs tabs={tabs} />}
        </div>

        <aside
          aria-label={T.INFO_TITLE}
          className="flex flex-col gap-4 border-t border-surface-100 bg-surface-50/50 p-5 lg:border-l lg:border-t-0"
        >
          <div className="rounded-xl border border-brand/15 bg-white p-3.5">
            <p className="text-xs text-surface-500">{T.MONTHLY_TOTAL}</p>
            <p className="mt-0.5 text-lg font-bold text-brand">{money(monthly)}</p>
          </div>

          <dl className="space-y-2.5 text-xs">
            {info
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="shrink-0 text-surface-500">{label}</dt>
                  <dd className="text-right font-medium text-surface-900">{value}</dd>
                </div>
              ))}
          </dl>

          {(contract || canCancel(order)) && (
            <div className="mt-auto flex flex-col gap-2 border-t border-surface-200/70 pt-4">
              {contract && (
                <ButtonCommon
                  size="sm"
                  variant={timeLeft ? "primary" : "outline"}
                  className="w-full justify-center"
                  onClick={onViewContract}
                >
                  {timeLeft ? <PenLine className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                  {timeLeft ? T.SIGN : T.VIEW_CONTRACT}
                </ButtonCommon>
              )}
              {canCancel(order) && (
                <ButtonCommon
                  size="sm"
                  variant="outline"
                  className="w-full justify-center border-rose-200 text-rose-600 hover:bg-rose-50"
                  onClick={onCancel}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  {T.CANCEL}
                </ButtonCommon>
              )}
            </div>
          )}
        </aside>
      </div>
      ) : null}
    </article>
  );
}

function ManageTabs({ tabs }: { tabs: { key: string; label: string; content: ReactNode }[] }) {
  const [activeKey, setActiveKey] = useState(tabs[0].key);
  const active = tabs.find((tab) => tab.key === activeKey) ?? tabs[0];

  return (
    <section aria-label={T.MANAGE_TITLE} className="space-y-3">
      <div role="tablist" aria-label={T.MANAGE_TITLE} className="flex gap-1 overflow-x-auto border-b border-surface-200">
        {tabs.map((tab) => {
          const selected = tab.key === active.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveKey(tab.key)}
              className={`-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${
                selected
                  ? "border-brand text-brand"
                  : "border-transparent text-surface-500 hover:text-surface-800"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" aria-label={active.label}>
        {active.content}
      </div>
    </section>
  );
}
