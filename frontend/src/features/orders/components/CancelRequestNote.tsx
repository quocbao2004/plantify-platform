import { LABELS } from "@/constants/labels";
import { formatCurrencyVND } from "@/utils";
import type { Order } from "../types";
import { CancelRefundAccount } from "./CancelRefundAccount";

const T = LABELS.orders.CANCEL_REQUEST;

function noteText({ cancel_request: request, status }: Order) {
  if (!request) return "";
  const refund = Number(request.refund_amount);
  const amount = formatCurrencyVND(refund);
  switch (request.status) {
    case "PENDING":
      return T.PENDING;
    case "APPROVED":
      return request.refund?.status === "PROCESSING" ? T.REFUND_PROCESSING(amount) : T.REFUNDING(amount);
    case "COMPLETED":
      return refund > 0 ? T.REFUNDED(amount) : "";
    case "REJECTED":
      return status === "PAID" || status === "PROCESSING" ? T.REJECTED(request.admin_notes) : "";
    default:
      return "";
  }
}

/** Yêu cầu hủy của đơn đang tới đâu, hiện ngay trên thẻ đơn. */
export function CancelRequestNote({ order }: { order: Order }) {
  const text = noteText(order);
  if (!text) return null;
  const request = order.cancel_request;
  return (
    <div className="space-y-2">
      <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        {text}
      </p>
      {request ? <CancelRefundAccount requestId={request.id} refund={request.refund} /> : null}
    </div>
  );
}
