import { ChevronDown, Truck } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { formatDateTime } from "@/utils";
import { mediaUrl } from "@/utils/mediaUrl";

export interface DeliveryHistoryEntry {
  ship_code: string;
  ship_type: string;
  ship_type_display: string;
  status: string;
  status_display: string;
  scheduled_date: string | null;
  proof_image?: string;
  events: {
    id: number;
    kind: string;
    label: string;
    occurred_at: string;
    scheduled_for?: string | null;
    staff_name: string;
  }[];
}

function statusLabel({ status, ship_type, status_display }: DeliveryHistoryEntry) {
  const T = LABELS.deliveryHistory;
  return status === "DELIVERED_PENDING_CONFIRM" && ship_type === "DELIVERY" ? T.WAITING_HANDOVER : status_display;
}

interface DeliveryHistoryProps {
  history?: DeliveryHistoryEntry[];
  /** Mốc đặt hàng: có thì khối này hiện ngay cả khi chưa có vận đơn. */
  placed?: { at?: string; statusLabel: string; hint?: string };
}

export function DeliveryHistory({ history = [], placed }: DeliveryHistoryProps) {
  const T = LABELS.deliveryHistory;
  if (!history.length && !placed) return null;

  return (
    <details open className="group rounded-xl border border-surface-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl p-4 text-sm font-semibold text-surface-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
        <Truck className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
        <span>{T.TITLE}</span>
        <span className="ml-auto text-xs font-normal text-surface-600">
          {history.length ? statusLabel(history[0]) : placed?.statusLabel}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-surface-500 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-3 px-4 pb-4">
      {placed?.hint && <p className="text-xs text-surface-600">{placed.hint}</p>}
      {placed && (
        <div className="relative ml-1 pl-4">
          <span className="absolute -left-1 top-1.5 h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
          <p className="text-xs font-medium text-surface-900">{T.PLACED}</p>
          {placed.at && <p className="text-xs text-surface-500">{formatDateTime(placed.at)}</p>}
        </div>
      )}
      {history.map((shipment) => (
        <div key={shipment.ship_code} className="space-y-3 rounded-lg border border-surface-100 p-3">
          <div className="space-y-1">
            <p className="text-sm font-medium text-surface-900">
              {shipment.ship_type_display} · <span className="font-mono">{shipment.ship_code}</span>
            </p>
            <p className="text-xs text-surface-600">
              {statusLabel(shipment)}
            </p>
            {shipment.scheduled_date && (
              <p className="text-xs text-surface-500">{T.SCHEDULED} · {formatDateTime(shipment.scheduled_date)}</p>
            )}
          </div>
          <ol className="ml-1 space-y-3 border-l border-surface-200">
            {shipment.events.map((event) => (
              <li key={event.id} className="relative pl-4">
                <span className="absolute -left-1 top-1.5 h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
                <p className="text-xs font-medium text-surface-900">
                  {shipment.ship_type === "PURCHASE" && event.kind === "HANDOVER" ? T.ARRIVED : event.label}
                  {event.staff_name ? ` · ${event.staff_name}` : ""}
                </p>
                <p className="text-xs text-surface-500">{formatDateTime(event.occurred_at)}</p>
                {event.scheduled_for && (
                  <p className="text-xs text-surface-600">{T.SCHEDULED} · {formatDateTime(event.scheduled_for)}</p>
                )}
              </li>
            ))}
          </ol>
          {shipment.proof_image && (
            <a href={mediaUrl(shipment.proof_image)} target="_blank" rel="noreferrer" className="text-xs font-medium text-brand underline">
              {T.PROOF}
            </a>
          )}
        </div>
      ))}
      </div>
    </details>
  );
}
