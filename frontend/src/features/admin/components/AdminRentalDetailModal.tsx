import { useState } from "react";
import { RentalPaymentStatus } from "./RentalPaymentStatus";
import { useNavigate } from "react-router-dom";
import { ClipboardCheck, FileText, Truck } from "lucide-react";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { LABELS } from "@/constants/labels";
import { rentalStatusOf } from "@/features/rentals/constants";
import { formatCurrencyVND, formatDateOnly, formatDateTime } from "@/utils";
import { useContractDocument } from "../hooks/useAdminContracts";
import {
  useAdminRental,
  useApproveRental,
  useCancelRental,
  useCompleteRefund,
  useSaveSurvey,
} from "../hooks/useAdminRentals";
import type { AdminRentalOrderDetail } from "../types";
import { ContractPreviewModal } from "./contracts/ContractPreviewModal";
import { AssignPlantsPanel } from "./AssignPlantsPanel";
import { LoadState } from "./contracts/LoadState";
import { NextStepCallout, RentalProgress } from "./RentalNextStep";
import { rentalNextStep } from "../utils/rentalNextStep";

const T = LABELS.adminRentals;
const MAX_SURVEY_LENGTH = 2000;
const MAX_REASON_LENGTH = 500;

type Step = "view" | "approve" | "cancel" | "assign" | "refund";

interface AdminRentalDetailModalProps {
  orderId: string;
  onClose: () => void;
}

export function AdminRentalDetailModal({ orderId, onClose }: AdminRentalDetailModalProps) {
  const { data, isError, refetch } = useAdminRental(orderId);
  const [contractId, setContractId] = useState<string>();
  const contractQuery = useContractDocument(contractId);
  return (
    <>
      <ModalCommon
        open
        onClose={onClose}
        title={data ? T.DETAIL_TITLE(data.order_code) : T.DETAIL_LOADING}
        className="max-w-3xl"
      >
        {data ? (
          <RentalReview order={data} onViewContract={setContractId} />
        ) : (
          <LoadState isError={isError} onRetry={() => void refetch()} />
        )}
      </ModalCommon>
      <ContractPreviewModal
        open={Boolean(contractId)}
        contractDocument={contractQuery.data}
        isError={contractQuery.isError}
        onClose={() => setContractId(undefined)}
      />
    </>
  );
}

interface RentalReviewProps {
  order: AdminRentalOrderDetail;
  onViewContract: (contractId: string) => void;
}

function RentalReview({ order, onViewContract }: RentalReviewProps) {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("view");
  const [notes, setNotes] = useState(order.survey_notes);
  const [reason, setReason] = useState("");
  const saveSurvey = useSaveSurvey();
  const approve = useApproveRental();
  const cancel = useCancelRental();
  const completeRefund = useCompleteRefund();

  const status = rentalStatusOf(order);
  const isPending = order.status === "PENDING";
  const { contract, lessee_info: lessee } = order;
  // Khớp với máy chủ: hủy được cho tới khi hợp đồng được ký.
  const canCancel =
    isPending || (order.status === "APPROVED" && (!contract || contract.status === "DRAFT"));
  // Khớp với máy chủ: đổi được cây cho tới khi vận đơn rời kho.
  const canAssign =
    order.status === "PAID" ||
    (order.status === "PREPARED" &&
      (order.delivery === null || ["PENDING", "ASSIGNED"].includes(order.delivery.status)));
  const trimmedNotes = notes.trim();
  const notesChanged = trimmedNotes !== order.survey_notes;
  const review = { id: order.id, ...(notesChanged ? { surveyNotes: trimmedNotes } : {}) };
  const hasShortage = order.details.some(
    (line) => (order.available_quantities[line.id] ?? line.quantity) < line.quantity,
  );
  const backToView = { onSettled: () => setStep("view") };
  const nextStep = rentalNextStep(order);

  const info: [string, string | undefined][] = [
    [T.LESSEE, lessee.name || order.recipient_name],
    [T.ID_NUMBER, lessee.id_number],
    [T.REPRESENTATIVE, [lessee.representative, lessee.position].filter(Boolean).join(" - ")],
    [T.EMAIL, lessee.email || order.user_email],
    [T.RECIPIENT, `${order.recipient_name} - ${order.recipient_phone}`],
    [T.ADDRESS, order.delivery_address],
    [T.PERIOD, `${formatDateOnly(order.start_date)} - ${formatDateOnly(order.end_date)}`],
    [T.PAYMENT_PLAN, order.payment_plan_display],
    [T.TOTAL, formatCurrencyVND(Number(order.total_rental_amount))],
    [T.DEPOSIT, formatCurrencyVND(Number(order.deposit_amount))],
    [T.CONTRACT, contract?.contract_code],
    [
      T.SIGN_DEADLINE,
      contract?.status === "DRAFT" && contract.sign_deadline
        ? formatDateTime(contract.sign_deadline)
        : undefined,
    ],
    [
      T.PAYMENT_DEADLINE,
      order.status === "CONTRACT_SIGNED" && order.payment_deadline
        ? formatDateTime(order.payment_deadline)
        : undefined,
    ],
    [
      T.FIRST_PAYMENT,
      order.first_payment
        ? order.status === "CONTRACT_SIGNED"
          ? T.UNPAID(formatCurrencyVND(Number(order.first_payment.total)))
          : order.first_payment.cod && order.first_payment.status !== "SUCCESS"
            ? // Khách hẹn trả tiền mặt: đơn đi tiếp nhưng cửa hàng chưa nhận tiền.
              T.PAYMENT_COD(formatCurrencyVND(Number(order.first_payment.total)))
            : T.PAID_AT(
                formatCurrencyVND(Number(order.first_payment.total)),
                order.first_payment.paid_at ? formatDateTime(order.first_payment.paid_at) : "",
              )
        : undefined,
    ],
    [
      T.DELIVERY,
      order.delivery
        ? T.DELIVERY_VALUE(
            formatDateOnly(order.delivery.scheduled_date),
            order.delivery.slot_display,
            order.delivery.ship_code,
            order.delivery.staff_name,
          )
        : undefined,
    ],
    [T.ASSIGNED_ASSETS, order.assigned_assets.map((asset) => asset.asset_code).join(", ")],
    [
      T.HANDOVER,
      order.handover
        ? order.handover.status === "PENDING"
          ? T.HANDOVER_PENDING(formatDateTime(order.handover.created_at))
          : order.handover.status === "CONFIRMED"
            ? T.HANDOVER_CONFIRMED(formatDateTime(order.handover.responded_at ?? order.handover.created_at))
            : T.HANDOVER_REJECTED(order.handover.reject_reason)
        : undefined,
    ],
    [
      T.FAILED_DELIVERIES,
      order.failed_deliveries > 0
        ? T.FAILED_DELIVERIES_VALUE(order.failed_deliveries, order.last_failure_reason)
        : undefined,
    ],
    [
      T.REFUND,
      order.refund
        ? T.REFUND_VALUE(
            order.refund.refund_code,
            formatCurrencyVND(Number(order.refund.amount)),
            order.refund.status_display,
          )
        : undefined,
    ],
    [T.CUSTOMER_NOTES, order.notes],
    [T.CANCEL_REASON, order.cancel_reason],
  ];

  if (step === "assign") {
    return (
      <div className="text-sm">
        <AssignPlantsPanel order={order} onDone={() => setStep("view")} onBack={() => setStep("view")} />
      </div>
    );
  }

  return (
    <div className="space-y-5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <BadgeCommon variant={status.variant} dot dotColor={status.dotColor}>
          {status.label}
        </BadgeCommon>
        {isPending && order.needs_survey ? (
          <BadgeCommon variant="warning">{T.NEEDS_SURVEY}</BadgeCommon>
        ) : null}
        <RentalPaymentStatus order={order} />
      </div>

      <RentalProgress order={order} />
      {step === "view" ? <NextStepCallout step={nextStep} /> : null}

      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {info
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-surface-500">{label}</dt>
              <dd className="break-words font-medium text-surface-900">{value}</dd>
            </div>
          ))}
      </dl>

      <ul className="divide-y divide-surface-100 rounded-xl border border-surface-200">
        {order.details.map((line) => {
          const available = order.available_quantities[line.id];
          return (
            <li key={line.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium text-surface-900">{line.plant_name}</p>
                <p className="text-xs text-surface-500">
                  {line.plant_size ? `${LABELS.orders.SIZE_PREFIX(line.plant_size)} · ` : ""}
                  {T.QUANTITY(line.quantity)}
                </p>
              </div>
              <div className="text-right">
                <p className="font-medium text-surface-900">
                  {LABELS.rentals.PER_MONTH(
                    formatCurrencyVND(Number(line.rental_price) * line.quantity),
                  )}
                </p>
                {available === undefined ? null : (
                  <p
                    className={`text-xs ${available < line.quantity ? "font-medium text-red-600" : "text-surface-500"}`}
                  >
                    {T.AVAILABLE(available)}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {isPending ? (
        <div className="space-y-2">
          <TextareaCommon
            label={T.SURVEY_NOTES}
            helperText={T.SURVEY_HELPER}
            maxLength={MAX_SURVEY_LENGTH}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          {notesChanged ? (
            <ButtonCommon
              variant="outline"
              size="sm"
              isLoading={saveSurvey.isPending}
              onClick={() => saveSurvey.mutate(review)}
            >
              {T.SAVE_NOTES}
            </ButtonCommon>
          ) : null}
        </div>
      ) : order.survey_notes ? (
        <div>
          <p className="text-xs text-surface-500">{T.SURVEY_NOTES}</p>
          <p className="whitespace-pre-line text-surface-900">{order.survey_notes}</p>
        </div>
      ) : null}

      <div className="space-y-3 border-t border-surface-200 pt-4">
        {step === "approve" ? (
          <p className="text-surface-600">{T.APPROVE_WITHOUT_SURVEY}</p>
        ) : null}
        {step === "cancel" ? (
          <TextareaCommon
            label={isPending ? T.REJECT_REASON : T.CANCEL_REASON}
            helperText={T.REASON_HELPER}
            autoFocus
            maxLength={MAX_REASON_LENGTH}
            required
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        ) : null}
        {step === "refund" ? (
          <TextareaCommon
            label={T.REFUND_NOTES}
            helperText={T.REFUND_COMPLETE_HELP}
            autoFocus
            maxLength={MAX_REASON_LENGTH}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        ) : null}
        {step === "view" && hasShortage ? (
          <p className="text-red-600">{T.SHORTAGE}</p>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2">
          {step === "view" ? (
            <>
              {canCancel ? (
                <ButtonCommon
                  variant="ghost"
                  className="text-red-600"
                  disabled={approve.isPending}
                  onClick={() => setStep("cancel")}
                >
                  {isPending ? T.REJECT : T.CANCEL_ORDER}
                </ButtonCommon>
              ) : null}
              {isPending ? (
                <ButtonCommon
                  disabled={hasShortage}
                  isLoading={approve.isPending}
                  // Chỉ hỏi lại khi đơn cần khảo sát mà chưa có ghi chú; còn lại bấm là duyệt.
                  onClick={() =>
                    order.needs_survey && !trimmedNotes ? setStep("approve") : approve.mutate(review)
                  }
                >
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                  {T.APPROVE}
                </ButtonCommon>
              ) : null}
              {nextStep.action === "shipping" ? (
                <ButtonCommon onClick={() => navigate("/admin/shipping")}>
                  <Truck className="h-4 w-4" aria-hidden="true" />
                  {LABELS.rentalNextStep.ACTIONS.shipping}
                </ButtonCommon>
              ) : null}
              {order.refund?.status === "PENDING" ? (
                <ButtonCommon onClick={() => setStep("refund")}>{T.REFUND_COMPLETE}</ButtonCommon>
              ) : null}
              {canAssign ? (
                <ButtonCommon
                  variant={order.delivery ? "outline" : "primary"}
                  onClick={() => setStep("assign")}
                >
                  <Truck className="h-4 w-4" aria-hidden="true" />
                  {order.status === "PAID" ? T.ASSIGN : order.delivery ? T.REASSIGN : T.REDELIVER}
                </ButtonCommon>
              ) : null}
              {contract ? (
                <ButtonCommon
                  variant={contract.status === "DRAFT" ? "primary" : "outline"}
                  onClick={() => onViewContract(contract.id)}
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  {T.VIEW_CONTRACT}
                </ButtonCommon>
              ) : order.status === "APPROVED" ? (
                <ButtonCommon onClick={() => navigate("/admin/contracts/new")}>
                  {LABELS.contracts.CREATE}
                </ButtonCommon>
              ) : null}
            </>
          ) : (
            <>
              <ButtonCommon
                variant="outline"
                disabled={approve.isPending || cancel.isPending || completeRefund.isPending}
                onClick={() => setStep("view")}
              >
                {LABELS.contracts.BACK}
              </ButtonCommon>
              {step === "refund" ? (
                <ButtonCommon
                  isLoading={completeRefund.isPending}
                  onClick={() => completeRefund.mutate({ id: order.id, notes: reason.trim() }, backToView)}
                >
                  {T.REFUND_COMPLETE_CONFIRM}
                </ButtonCommon>
              ) : step === "approve" ? (
                <ButtonCommon
                  isLoading={approve.isPending}
                  onClick={() => approve.mutate(review, backToView)}
                >
                  {T.APPROVE_CONFIRM}
                </ButtonCommon>
              ) : (
                <ButtonCommon
                  variant="danger"
                  disabled={!reason.trim()}
                  isLoading={cancel.isPending}
                  onClick={() => cancel.mutate({ ...review, reason: reason.trim() }, backToView)}
                >
                  {isPending ? T.REJECT_CONFIRM : T.CANCEL_CONFIRM}
                </ButtonCommon>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
