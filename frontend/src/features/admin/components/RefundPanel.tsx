import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { BadgeCommon, ButtonCommon, TextFieldCommon } from "@/components/common";
import { RefundAccountLines } from "@/components/common/RefundAccountForm";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { ProofImageUploader } from "@/features/staff/components/ProofImageUploader";
import { notify } from "@/services/notifications";
import { isRefundOpen, type RefundActionInput, type RefundInfo } from "@/types/refund";
import { formatCurrencyVND, formatDateTime } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { mediaUrl } from "@/utils/mediaUrl";

const T = LABELS.refunds;

interface RefundPanelProps {
  id: string;
  refund: RefundInfo;
  /** Chạy một bước rồi trả về trạng thái mới của khoản hoàn. */
  onAction: (input: RefundActionInput) => Promise<string | undefined>;
  /** Tải lại dữ liệu, kể cả khi lỗi vì VNPay từ chối cũng làm đổi khoản hoàn. */
  onSettled: () => void;
}

/** Hoàn tiền cho khách: gửi VNPay, hỏi lại kết quả, hoặc chuyển khoản tay kèm biên lai. */
export function RefundPanel({ id, refund, onAction, onSettled }: RefundPanelProps) {
  const [form, setForm] = useState<"manual" | "compare" | null>(null);
  const [receipt, setReceipt] = useState("");
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const run = useMutation({
    mutationFn: onAction,
    onSuccess: (status) => {
      setForm(null);
      setReceipt("");
      setNotes("");
      if (status === "COMPLETED") notify.success(MESSAGES.REFUND_COMPLETED);
      else if (status === "PROCESSING") notify.info(MESSAGES.REFUND_PROCESSING);
      else notify.info(MESSAGES.REFUND_REOPENED);
    },
    onSettled,
    meta: { silentError: true },
  });
  const pending = (action: RefundActionInput["action"]) => run.isPending && run.variables?.action === action;
  const toggle = (next: "manual" | "compare") => {
    run.reset();
    setNotes("");
    setForm(form === next ? null : next);
  };

  if (refund.status === "COMPLETED") {
    return (
      <p className="text-xs text-emerald-700">
        {refund.processed_at ? T.DONE(refund.method_display, formatDateTime(refund.processed_at)) : refund.status_display}
        {refund.receipt_image ? (
          <>
            {" · "}
            <a href={mediaUrl(refund.receipt_image)} target="_blank" rel="noreferrer" className="underline">
              {T.RECEIPT_LINK}
            </a>
          </>
        ) : null}
      </p>
    );
  }

  const processing = refund.status === "PROCESSING";
  return (
    <section aria-label={T.TITLE} className="space-y-3 rounded-lg border border-surface-200 bg-white p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-surface-900">
          {T.TITLE}: {formatCurrencyVND(Number(refund.amount))}
        </p>
        <BadgeCommon variant={processing ? "info" : "warning"} size="sm">
          {processing ? refund.status_display : T.WAITING}
        </BadgeCommon>
      </div>
      {refund.message ? (
        <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
          {refund.message}
        </p>
      ) : null}
      {run.error && getApiErrorMessage(run.error) !== refund.message ? (
        <p role="alert" className="text-xs text-rose-600">
          {getApiErrorMessage(run.error)}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        {processing ? (
          <>
            <ButtonCommon size="sm" variant="outline" disabled={run.isPending} onClick={() => toggle("compare")}>
              {T.COMPARE}
            </ButtonCommon>
            <ButtonCommon
              size="sm"
              disabled={run.isPending}
              isLoading={pending("check")}
              onClick={() => run.mutate({ action: "check" })}
            >
              {T.CHECK}
            </ButtonCommon>
          </>
        ) : isRefundOpen(refund.status) ? (
          <>
            <ButtonCommon size="sm" variant="outline" disabled={run.isPending} onClick={() => toggle("manual")}>
              {T.MANUAL}
            </ButtonCommon>
            <ButtonCommon
              size="sm"
              disabled={run.isPending}
              isLoading={pending("vnpay")}
              onClick={() => run.mutate({ action: "vnpay" })}
            >
              {T.VNPAY}
            </ButtonCommon>
          </>
        ) : null}
      </div>

      {processing && form === "compare" ? (
        <div className="space-y-3 border-t border-surface-100 pt-3">
          <p className="text-xs text-surface-600">{T.COMPARE_HELP}</p>
          <TextFieldCommon
            id={`refund-reference-${id}`}
            label={T.COMPARE_REFERENCE}
            maxLength={500}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <ButtonCommon
              size="sm"
              variant="outline"
              disabled={run.isPending}
              isLoading={pending("failed")}
              onClick={() => run.mutate({ action: "failed" })}
            >
              {T.COMPARE_FAILED}
            </ButtonCommon>
            <ButtonCommon
              size="sm"
              disabled={!notes.trim() || run.isPending}
              isLoading={pending("confirm")}
              onClick={() => run.mutate({ action: "confirm", notes: notes.trim() })}
            >
              {T.COMPARE_DONE}
            </ButtonCommon>
          </div>
        </div>
      ) : null}

      {!processing && form === "manual" ? (
        <div className="space-y-3 border-t border-surface-100 pt-3">
          <p className="text-xs text-surface-600">{T.MANUAL_HELP}</p>
          {refund.account_number ? (
            <div className="space-y-1 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
              <p className="font-medium text-emerald-900">{T.CUSTOMER_ACCOUNT}</p>
              <RefundAccountLines account={refund} />
            </div>
          ) : (
            <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              {T.NO_CUSTOMER_ACCOUNT}
            </p>
          )}
          <ProofImageUploader
            id={`refund-receipt-${id}`}
            label={T.RECEIPT}
            value={receipt}
            onChange={setReceipt}
            onUploadingChange={setUploading}
            disabled={run.isPending}
          />
          <TextFieldCommon
            id={`refund-notes-${id}`}
            label={T.MANUAL_NOTES}
            maxLength={500}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          <div className="flex justify-end">
            <ButtonCommon
              size="sm"
              disabled={!receipt || uploading || run.isPending}
              isLoading={pending("manual")}
              onClick={() => run.mutate({ action: "manual", receipt_image: receipt, notes: notes.trim() })}
            >
              {T.MANUAL_SUBMIT}
            </ButtonCommon>
          </div>
        </div>
      ) : null}
    </section>
  );
}
