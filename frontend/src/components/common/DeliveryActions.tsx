import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LifeBuoy } from "lucide-react";
import { ButtonCommon, TextareaCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import { getApiErrorMessage } from "@/utils/apiError";

export function DeliveryActions({ orderId, kind, canConfirm = false }: {
  orderId: string;
  kind: "rental" | "purchase";
  canConfirm?: boolean;
}) {
  const T = LABELS.deliveryHistory;
  const client = useQueryClient();
  const [reporting, setReporting] = useState(false);
  const [description, setDescription] = useState("");
  const [notice, setNotice] = useState("");
  const base = kind === "rental" ? API_ENDPOINTS.RENTALS.ORDERS : API_ENDPOINTS.ORDERS.ORDERS;
  const support = useMutation({
    mutationFn: () => httpClient.post(`${base}${orderId}/delivery/support/`, { description: description.trim() }),
    onSuccess: () => {
      setReporting(false);
      setDescription("");
      setNotice(T.SUPPORT_SENT);
    },
    meta: { silentError: true },
  });
  const confirm = useMutation({
    mutationFn: () => httpClient.post(`${base}${orderId}/delivery/confirm/`),
    onSuccess: () => {
      setNotice(T.CONFIRMED);
      void client.invalidateQueries({ queryKey: ["orders"] });
    },
    meta: { silentError: true },
  });
  const error = support.error ?? confirm.error;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {kind === "purchase" && canConfirm && (
          <ButtonCommon size="sm" isLoading={confirm.isPending} onClick={() => confirm.mutate()}>{T.CONFIRM}</ButtonCommon>
        )}
        {!reporting && (
          <ButtonCommon size="sm" variant="outline" onClick={() => {
            support.reset();
            setNotice("");
            setReporting(true);
          }}>
            <LifeBuoy className="h-4 w-4" aria-hidden="true" />{T.SUPPORT}
          </ButtonCommon>
        )}
      </div>
      {reporting && (
        <div className="space-y-2 rounded-xl border border-surface-200 bg-white p-3">
          <TextareaCommon label={T.SUPPORT_DESCRIPTION} required minLength={5} maxLength={1000}
            value={description} onChange={(event) => setDescription(event.target.value)} />
          <div className="flex justify-end gap-2">
            <ButtonCommon size="sm" variant="outline" disabled={support.isPending} onClick={() => setReporting(false)}>{T.CANCEL}</ButtonCommon>
            <ButtonCommon size="sm" disabled={description.trim().length < 5} isLoading={support.isPending}
              onClick={() => support.mutate()}>{T.SUPPORT_SEND}</ButtonCommon>
          </div>
        </div>
      )}
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="text-sm text-rose-700">{getApiErrorMessage(error)}</p>}
    </div>
  );
}
