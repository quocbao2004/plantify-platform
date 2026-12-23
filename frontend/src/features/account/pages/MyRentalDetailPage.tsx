import { useState, type ReactNode } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CalendarDays } from "lucide-react";
import { BadgeCommon, ButtonCommon, LinkCommon, LoadingOverlay, ModalCommon } from "@/components/common";
import { DeliveryActions } from "@/components/common/DeliveryActions";
import { DeliveryHistory } from "@/components/common/DeliveryHistory";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { rentalsApi } from "@/features/rentals/api/rentalsApi";
import { BuyoutPanel } from "@/features/rentals/components/BuyoutPanel";
import { CarePanel } from "@/features/rentals/components/CarePanel";
import { ContractFrame } from "@/features/rentals/components/ContractFrame";
import { ContractSigningPanel } from "@/features/rentals/components/ContractSigningPanel";
import { ExtensionPanel } from "@/features/rentals/components/ExtensionPanel";
import { InvoicePanel } from "@/features/rentals/components/InvoicePanel";
import { RentalCard, signingTimeLeftFor } from "@/features/rentals/components/RentalCard";
import { rentalStatusOf } from "@/features/rentals/constants";
import type { CustomerRentalOrder } from "@/features/rentals/types";
import { cn, formatDateOnly } from "@/utils";
import { StageBar, deadlineText } from "../components/AccountParts";
import { CareSchedule } from "../components/CareSchedule";
import { PaymentScheduleTable } from "../components/PaymentScheduleTable";
import { useMyRental } from "../hooks/useAccount";
import { customerNextStep } from "../utils/customerNextStep";
import { ACCOUNT_ROUTES } from "../utils/todoLink";

const T = LABELS.account;

/** Các tab có nội dung với đơn này; tab không áp dụng thì ẩn hẳn thay vì để trống. */
function tabsFor(order: CustomerRentalOrder): string[] {
  const renting = order.status === "ACTIVE" && order.contract?.status === "ACTIVE";
  // Khi đang quyết toán vẫn cần tab Chăm sóc để xem khoản bồi thường cây hư.
  const settling = order.status === "ACTIVE" && order.contract?.status === "SETTLING";
  return [
    "overview",
    "contract",
    "payments",
    ...(renting || settling ? ["care"] : []),
    ...(renting ? ["extend"] : []),
    ...(order.delivery_history?.length ? ["delivery"] : []),
  ];
}

export function MyRentalDetailPage() {
  const { id = "" } = useParams();
  const rental = useMyRental(id);
  if (rental.isLoading) return <LoadingOverlay />;
  if (!rental.data) {
    return (
      <div className="space-y-3">
        <BackLink />
        <p role="alert" className="text-sm text-surface-600">{T.RENTALS.NOT_FOUND}</p>
      </div>
    );
  }
  return <RentalDetail order={rental.data} />;
}

function BackLink() {
  return (
    <LinkCommon to={ACCOUNT_ROUTES.RENTALS} className="inline-flex items-center gap-1 text-sm text-surface-600 hover:text-brand">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      {T.RENTALS.BACK}
    </LinkCommon>
  );
}

function RentalDetail({ order }: { order: CustomerRentalOrder }) {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const tabs = tabsFor(order);
  const tab = tabs.includes(params.get("tab") ?? "") ? (params.get("tab") as string) : "overview";
  const [cancelling, setCancelling] = useState(false);
  const step = customerNextStep(order);
  const stepText = T.NEXT.STEPS[step.key];
  const status = rentalStatusOf(order);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["user-rentals"] });
  const openTab = (next: string) => setParams(next === "overview" ? {} : { tab: next }, { replace: true });

  const cancel = useMutation({
    mutationFn: rentalsApi.cancel,
    onSettled: () => {
      setCancelling(false);
      refresh();
    },
    meta: { successMessage: MESSAGES.RENTAL_CANCELLED, errorMessage: MESSAGES.RENTAL_CANCEL_ERROR },
  });

  const panels: Record<string, ReactNode> = {
    overview: (
      <RentalCard order={order} embedded onCancel={() => setCancelling(true)} onViewContract={() => openTab("contract")} />
    ),
    contract: <ContractTab order={order} onSigned={refresh} />,
    payments: (
      <div className="space-y-6">
        <PaymentScheduleTable orderId={order.id} onOpenTab={openTab} />
        {order.contract?.invoices?.length ? <InvoicePanel contract={order.contract} /> : null}
        <LinkCommon to={ACCOUNT_ROUTES.TRANSACTIONS} className="inline-block text-sm text-brand hover:underline">
          {T.NAV.TRANSACTIONS} →
        </LinkCommon>
      </div>
    ),
    care: order.contract ? (
      <div className="space-y-6">
        <CareSchedule contractId={order.contract.id} />
        <CarePanel contractId={order.contract.id} />
      </div>
    ) : null,
    extend: order.contract ? (
      <div className="space-y-6">
        <ExtensionPanel contractId={order.contract.id} />
        {order.contract.terminated_for_debt_at ? null : <BuyoutPanel contractId={order.contract.id} />}
      </div>
    ) : null,
    delivery: (
      <div className="space-y-3">
        <DeliveryHistory history={order.delivery_history ?? []} />
        <DeliveryActions orderId={order.id} kind="rental" />
      </div>
    ),
  };

  return (
    <div className="space-y-5">
      <BackLink />
      <header className="space-y-4 rounded-2xl border border-surface-200/80 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-xl font-bold text-surface-900">
              {order.details.map((line) => line.plant_name).join(", ")}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-surface-500">
              <span className="font-mono">{order.contract?.contract_code || order.order_code}</span>
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                {formatDateOnly(order.start_date)} - {formatDateOnly(order.end_date)}
              </span>
            </p>
          </div>
          <BadgeCommon variant={status.variant} dot dotColor={status.dotColor}>
            {status.label}
          </BadgeCommon>
        </div>
        <StageBar order={order} showLabels />
        <section
          aria-label={T.NEXT.HEADING}
          data-testid="customer-next-step"
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4",
            step.actor === "you" ? "border-amber-200 bg-amber-50" : "border-surface-200 bg-surface-50",
          )}
        >
          <div className="min-w-0">
            <p className={cn("text-xs font-semibold uppercase tracking-wide", step.actor === "you" ? "text-amber-700" : "text-surface-500")}>
              {T.NEXT.HEADING} · {step.actor === "you"
                ? T.NEXT.YOU
                : step.actor === "shop"
                  ? T.NEXT.SHOP
                  : step.key === "RENTING" || step.key === "SETTLING"
                    ? T.NEXT.ACTIVE
                    : T.NEXT.DONE}
            </p>
            <p className="mt-1 font-semibold text-surface-900">{stepText.title}</p>
            {stepText.detail ? <p className="mt-0.5 text-sm text-surface-600">{stepText.detail}</p> : null}
            {step.deadline ? <p className="mt-1 text-xs font-medium text-amber-700">{deadlineText(step.deadline)}</p> : null}
          </div>
          {step.actor === "you" && step.tab !== tab ? (
            <ButtonCommon size="sm" onClick={() => openTab(step.tab)}>
              {stepText.title}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </ButtonCommon>
          ) : null}
        </section>
      </header>

      <div role="tablist" aria-label={T.NEXT.HEADING} className="flex gap-1 overflow-x-auto border-b border-surface-200">
        {tabs.map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={key === tab}
            onClick={() => openTab(key)}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              key === tab ? "border-brand text-brand" : "border-transparent text-surface-500 hover:text-surface-800",
            )}
          >
            {T.TABS[key]}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={T.TABS[tab]}>
        {panels[tab]}
      </div>

      <ModalCommon open={cancelling} onClose={() => setCancelling(false)} title={LABELS.rentals.CANCEL_TITLE} className="max-w-md">
        <div className="space-y-4">
          <p className="text-sm text-surface-600">{LABELS.rentals.CANCEL_TEXT(order.order_code)}</p>
          <div className="flex justify-end gap-2 border-t border-surface-100 pt-2">
            <ButtonCommon variant="outline" size="sm" onClick={() => setCancelling(false)}>
              {LABELS.orders.CANCEL_DISMISS}
            </ButtonCommon>
            <ButtonCommon variant="danger" size="sm" isLoading={cancel.isPending} onClick={() => cancel.mutate({ id: order.id })}>
              {LABELS.rentals.CANCEL_CONFIRM}
            </ButtonCommon>
          </div>
        </div>
      </ModalCommon>
    </div>
  );
}

/** Hợp đồng hiển thị ngay trong trang; đang chờ ký thì kèm khung nhập mã ký bên dưới. */
function ContractTab({ order, onSigned }: { order: CustomerRentalOrder; onSigned: () => void }) {
  const contractId = order.contract?.id;
  const document = useQuery({
    queryKey: ["user-rental-contract", contractId],
    queryFn: () => rentalsApi.getDocument(contractId ?? ""),
    enabled: Boolean(contractId),
    gcTime: 0,
    meta: { silentError: true },
  });
  if (!order.contract) return <p className="text-sm text-surface-500">{T.CONTRACT_NONE}</p>;
  if (!document.data) {
    return (
      <div className="space-y-3 py-10 text-center text-sm text-surface-500">
        <p role="status">{document.isError ? LABELS.contracts.LOAD_ERROR : LABELS.common.LOADING_DATA}</p>
        {document.isError ? (
          <ButtonCommon variant="outline" size="sm" onClick={() => void document.refetch()}>
            {LABELS.orders.RETRY}
          </ButtonCommon>
        ) : null}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {order.contract.signed_date ? (
        <p className="text-sm text-emerald-700">{T.CONTRACT_SIGNED_ON(formatDateOnly(order.contract.signed_date))}</p>
      ) : null}
      <div className="contract-preview-dialog overflow-hidden rounded-2xl border border-surface-200 bg-white">
        <ContractFrame contractDocument={document.data} />
      </div>
      {signingTimeLeftFor(order) ? (
        <ContractSigningPanel
          contractId={order.contract.id}
          version={document.data.version}
          onSigned={onSigned}
          onOutdated={() => {
            void document.refetch();
            onSigned();
          }}
        />
      ) : null}
    </div>
  );
}
