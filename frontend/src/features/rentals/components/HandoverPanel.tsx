import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardSignature } from "lucide-react";
import { ButtonCommon, TextareaCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { formatDateTime } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { rentalsApi } from "../api/rentalsApi";
import type { CustomerRentalOrder, RentalHandover } from "../types";
import { mediaUrl } from "@/utils/mediaUrl";

const T = LABELS.rentals;
const MAX_REASON_LENGTH = 500;

interface HandoverPanelProps {
  order: CustomerRentalOrder;
  handover: RentalHandover;
}

/** Biên bản bàn giao: khách xem ảnh từng cây tại chỗ rồi xác nhận hoặc không đồng ý. */
export function HandoverPanel({ order, handover }: HandoverPanelProps) {
  const queryClient = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["user-rentals"] });
  const confirm = useMutation({
    mutationFn: rentalsApi.confirmHandover,
    onSuccess: refresh,
    meta: { silentError: true, successMessage: MESSAGES.RENTAL_HANDOVER_CONFIRMED },
  });
  const reject = useMutation({
    mutationFn: rentalsApi.rejectHandover,
    onSuccess: refresh,
    meta: { silentError: true, successMessage: MESSAGES.RENTAL_HANDOVER_REJECTED },
  });

  const waiting = order.status === "HANDOVER" && handover.status === "PENDING";
  // Nhân viên chụp một ảnh chung cho mọi cây: hiện một ảnh lớn thay vì lặp lại ở từng cây.
  const photosUsed = new Set(handover.items.map((item) => item.photo));
  const sharedPhoto = handover.items.length > 1 && photosUsed.size === 1 ? handover.items[0].photo : "";
  if (handover.status === "REJECTED" && order.status === "PREPARED") {
    return (
      <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
        {T.HANDOVER_REJECTED(handover.reject_reason)}
      </p>
    );
  }
  if (!waiting && handover.status !== "CONFIRMED") return null;
  const error = confirm.error ?? reject.error;

  return (
    <section
      aria-label={T.HANDOVER_TITLE}
      className={`space-y-3 rounded-xl border p-4 ${
        waiting ? "border-amber-200 bg-amber-50/60" : "border-emerald-200 bg-emerald-50/60"
      }`}
    >
      <div className="flex items-start gap-2">
        {waiting ? (
          <ClipboardSignature className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
        )}
        <div className="text-sm">
          <p className={`font-medium ${waiting ? "text-amber-800" : "text-emerald-800"}`}>
            {waiting
              ? T.HANDOVER_WAITING
              : T.HANDOVER_CONFIRMED(handover.responded_at ? formatDateTime(handover.responded_at) : "")}
          </p>
          <p className="text-xs text-surface-600">
            {T.HANDOVER_BY(handover.staff_name, formatDateTime(handover.created_at))}
          </p>
        </div>
      </div>

      {sharedPhoto ? (
        <div className="space-y-2">
          <a href={mediaUrl(sharedPhoto)} target="_blank" rel="noreferrer">
            <img
              src={mediaUrl(sharedPhoto)}
              alt={T.HANDOVER_GROUP_PHOTO_ALT}
              className="max-h-72 w-full rounded-lg border border-surface-200 object-cover"
            />
          </a>
          <ul className="space-y-0.5 text-xs">
            {handover.items.map((item) => (
              <li key={item.asset}>
                <span className="font-semibold text-surface-900">
                  {item.plant_name}
                  {item.size ? ` (${item.size})` : ""}
                </span>{" "}
                <span className="text-surface-500">
                  · {item.asset_code} · {item.health}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : handover.items.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {handover.items.map((item) => (
              <li key={item.asset} className="overflow-hidden rounded-lg border border-surface-200 bg-white">
                <a href={mediaUrl(item.photo)} target="_blank" rel="noreferrer">
                  <img
                    src={mediaUrl(item.photo)}
                    alt={T.HANDOVER_PHOTO_ALT(item.asset_code)}
                    className="h-40 w-full object-cover"
                  />
                </a>
                <div className="p-2 text-xs">
                  <p className="font-semibold text-surface-900">
                    {item.plant_name}
                    {item.size ? ` (${item.size})` : ""}
                  </p>
                  <p className="text-surface-500">
                    {item.asset_code} · {item.health}
                  </p>
                </div>
              </li>
            ))}
          </ul>
      )}
      {waiting ? (
        <>
          {handover.notes ? <p className="text-xs text-surface-600">{handover.notes}</p> : null}

          {rejecting ? (
            <TextareaCommon
              label={T.HANDOVER_REJECT_REASON}
              helperText={T.HANDOVER_REJECT_HELP}
              autoFocus
              required
              maxLength={MAX_REASON_LENGTH}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          ) : null}
          {error ? (
            <p role="alert" className="text-xs text-rose-600">
              {getApiErrorMessage(error)}
            </p>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2">
            {rejecting ? (
              <>
                <ButtonCommon size="sm" variant="outline" disabled={reject.isPending} onClick={() => setRejecting(false)}>
                  {LABELS.contracts.BACK}
                </ButtonCommon>
                <ButtonCommon
                  size="sm"
                  variant="danger"
                  disabled={!reason.trim()}
                  isLoading={reject.isPending}
                  onClick={() => reject.mutate({ id: order.id, reason: reason.trim() })}
                >
                  {T.HANDOVER_REJECT_CONFIRM}
                </ButtonCommon>
              </>
            ) : (
              <>
                <ButtonCommon
                  size="sm"
                  variant="outline"
                  className="border-rose-200 text-rose-600 hover:bg-rose-50"
                  disabled={confirm.isPending}
                  onClick={() => setRejecting(true)}
                >
                  {T.HANDOVER_REJECT}
                </ButtonCommon>
                <ButtonCommon size="sm" isLoading={confirm.isPending} onClick={() => confirm.mutate(order.id)}>
                  {T.HANDOVER_CONFIRM}
                </ButtonCommon>
              </>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
}
