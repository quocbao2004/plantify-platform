import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Copy } from "lucide-react";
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

/** Hoàn tiền cho khách: hiển thị sẵn tài khoản nhận tiền, gửi VNPay, hỏi lại kết quả, hoặc chuyển khoản tay kèm biên lai. */
export function RefundPanel({ id, refund, onAction, onSettled }: RefundPanelProps) {
  const [showCompare, setShowCompare] = useState(false);
  const [receipt, setReceipt] = useState("");
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const run = useMutation({
    mutationFn: onAction,
    onSuccess: (status) => {
      setShowCompare(false);
      setReceipt("");
      setNotes("");
      if (status === "COMPLETED") notify.success(MESSAGES.REFUND_COMPLETED);
      else if (status === "PROCESSING") notify.info(MESSAGES.REFUND_PROCESSING);
      else notify.info(MESSAGES.REFUND_REOPENED);
    },
    onSettled,
    meta: { silentError: true },
  });
  const pending = (action: RefundActionInput["action"]) =>
    run.isPending && run.variables?.action === action;

  const copyAccountNumber = () => {
    if (!refund.account_number || !navigator.clipboard) return;
    void navigator.clipboard.writeText(refund.account_number).then(() => {
      notify.success(T.COPIED_ACCOUNT);
    });
  };

  const customerAccountBlock = refund.account_number ? (
    <div className="space-y-1.5 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-emerald-900">{T.CUSTOMER_ACCOUNT}</p>
        <ButtonCommon
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs text-emerald-800 hover:bg-emerald-100"
          onClick={copyAccountNumber}
        >
          <Copy className="w-3.5 h-3.5" />
          {T.COPY_ACCOUNT}
        </ButtonCommon>
      </div>
      <RefundAccountLines account={refund} />
    </div>
  ) : (
    <p
      role="status"
      className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800"
    >
      {T.NO_CUSTOMER_ACCOUNT}
    </p>
  );

  if (refund.status === "COMPLETED") {
    return (
      <div className="space-y-2">
        <p className="text-xs text-emerald-700">
          {refund.processed_at
            ? T.DONE(refund.method_display, formatDateTime(refund.processed_at))
            : refund.status_display}
          {refund.receipt_image ? (
            <>
              {" · "}
              <a
                href={mediaUrl(refund.receipt_image)}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                {T.RECEIPT_LINK}
              </a>
            </>
          ) : null}
        </p>
        {refund.account_number ? (
          <div className="text-xs">{customerAccountBlock}</div>
        ) : null}
      </div>
    );
  }

  const processing = refund.status === "PROCESSING";
  const open = isRefundOpen(refund.status);

  return (
    <section
      aria-label={T.TITLE}
      className="space-y-3 rounded-lg border border-surface-200 bg-white p-3.5 text-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-surface-900">
          {T.TITLE}: {formatCurrencyVND(Number(refund.amount))}
        </p>
        <BadgeCommon variant={processing ? "info" : "warning"} size="sm">
          {processing ? refund.status_display : T.WAITING}
        </BadgeCommon>
      </div>

      {refund.message ? (
        <p
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900"
        >
          {refund.message}
        </p>
      ) : null}

      {run.error && getApiErrorMessage(run.error) !== refund.message ? (
        <p role="alert" className="text-xs text-rose-600">
          {getApiErrorMessage(run.error)}
        </p>
      ) : null}

      {/* Hiển thị luôn tài khoản ngân hàng của khách ngay khi mở chi tiết */}
      {customerAccountBlock}

      {processing ? (
        <>
          <div className="flex flex-wrap justify-end gap-2">
            <ButtonCommon
              size="sm"
              variant="outline"
              disabled={run.isPending}
              onClick={() => {
                run.reset();
                setNotes("");
                setShowCompare((prev) => !prev);
              }}
            >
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
          </div>

          {showCompare ? (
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
        </>
      ) : open ? (
        <div className="space-y-3 border-t border-surface-100 pt-3">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-surface-800">{T.MANUAL_SECTION_TITLE}</p>
            <p className="text-xs text-surface-500">{T.MANUAL_HELP}</p>
          </div>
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
          <div className="flex flex-wrap justify-end gap-2">
            <ButtonCommon
              size="sm"
              variant="outline"
              disabled={!receipt || uploading || run.isPending}
              isLoading={pending("manual")}
              onClick={() =>
                run.mutate({ action: "manual", receipt_image: receipt, notes: notes.trim() })
              }
            >
              {T.MANUAL_SUBMIT}
            </ButtonCommon>
            <ButtonCommon
              size="sm"
              disabled={run.isPending}
              isLoading={pending("vnpay")}
              onClick={() => run.mutate({ action: "vnpay" })}
            >
              {T.VNPAY}
            </ButtonCommon>
          </div>
        </div>
      ) : null}
    </section>
  );
}
