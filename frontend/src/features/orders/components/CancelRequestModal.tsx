import React, { useEffect, useState } from "react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { LABELS } from "@/constants/labels";
import { formatCurrencyVND } from "@/utils";
import { USER_CANCEL_REASON_OPTIONS, USER_ORDER_PAYMENT_STATUS } from "../constants/orders";
import type { CancelRequestReason, CreateCancelRequestPayload, Order } from "../types";

const T = LABELS.orders.CANCEL_REQUEST;

interface CancelRequestModalProps {
  order: Order | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateCancelRequestPayload) => void;
}

/** Khách xin hủy đơn đang chuẩn bị; cửa hàng duyệt rồi đơn mới hủy. */
export function CancelRequestModal({ order, isSubmitting = false, onClose, onSubmit }: CancelRequestModalProps) {
  const [reason, setReason] = useState<CancelRequestReason>("CHANGED_MIND");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    setReason("CHANGED_MIND");
    setNotes("");
  }, [order?.id]);

  if (!order) return null;
  const isPaid = order.payment?.status === USER_ORDER_PAYMENT_STATUS.SUCCESS;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onSubmit({ order: order.id, request_type: "CANCEL_ORDER", reason, customer_notes: notes.trim() });
  };

  return (
    <ModalCommon open onClose={onClose} title={T.TITLE} className="max-w-md w-full">
      <FormCommon onSubmit={handleSubmit} className="space-y-4 pt-1">
        <p className="text-sm text-surface-600">
          {isPaid ? T.HELP_PAID(formatCurrencyVND(Number(order.total_amount))) : T.HELP_UNPAID}
        </p>
        <SelectCommon
          label={T.REASON}
          options={USER_CANCEL_REASON_OPTIONS}
          value={reason}
          onChange={(event) => setReason(event.target.value as CancelRequestReason)}
        />
        <TextareaCommon
          label={T.NOTES}
          rows={3}
          maxLength={1000}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
        <div className="flex items-center justify-end gap-2 border-t border-surface-100 pt-3">
          <ButtonCommon type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            {LABELS.orders.CANCEL_DISMISS}
          </ButtonCommon>
          <ButtonCommon type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
            {LABELS.orders.RETURN_SUBMIT}
          </ButtonCommon>
        </div>
      </FormCommon>
    </ModalCommon>
  );
}
