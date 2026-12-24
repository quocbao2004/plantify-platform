import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Truck } from "lucide-react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { CheckboxCommon } from "@/components/common/CheckboxCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { formatCurrencyVND } from "@/utils";
import { todayInputValue } from "@/utils/formatDate";
import { getApiErrorMessage } from "@/utils/apiError";
import { adminRentalsApi } from "../api/adminRentalsApi";
import type { AdminRentalOrderDetail, DeliverySlot } from "../types";
import { RENTAL_ORDERS_KEY } from "../hooks/rentalQueryKeys";
import { ADMIN_SHIPPING_QUERY_KEY } from "../hooks/useAdminShipping";
import { LoadState } from "./contracts/LoadState";

const T = LABELS.adminRentals;

const SLOT_OPTIONS = [
  { value: "MORNING", label: T.SLOT_MORNING },
  { value: "AFTERNOON", label: T.SLOT_AFTERNOON },
] as const;

interface AssignPlantsPanelProps {
  order: AdminRentalOrderDetail;
  onDone: () => void;
  onBack: () => void;
}

/** Kho chọn đúng từng cây khỏe cho đơn đã thanh toán, rồi hẹn ngày và buổi giao (BR-14, BR-24). */
export function AssignPlantsPanel({ order, onDone, onBack }: AssignPlantsPanelProps) {
  const queryClient = useQueryClient();
  const choices = useQuery({
    queryKey: ["admin-rental-assets", order.id],
    queryFn: () => adminRentalsApi.assets(order.id),
    gcTime: 0,
    meta: { silentError: true },
  });
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set(order.assigned_assets.map((asset) => asset.id)),
  );
  const redelivering = order.status === "PREPARED" && !order.delivery;
  // Giao lại có thể rơi vào sau ngày bắt đầu thuê, nên ngày mặc định không được lùi về quá khứ.
  const [day, setDay] = useState(
    order.delivery?.scheduled_date.slice(0, 10) ??
      (order.start_date < todayInputValue() ? todayInputValue() : order.start_date),
  );
  const [slot, setSlot] = useState<DeliverySlot>(order.delivery?.slot || "MORNING");
  const assign = useMutation({
    mutationFn: () =>
      adminRentalsApi.assignAssets(order.id, { assets: [...picked], delivery_date: day, slot }),
    onSuccess: async () => {
      for (const queryKey of [ADMIN_SHIPPING_QUERY_KEY, ["admin-inbox"]]) {
        void queryClient.invalidateQueries({ queryKey });
      }
      await queryClient.invalidateQueries({ queryKey: RENTAL_ORDERS_KEY });
      onDone();
    },
    meta: { silentError: true, successMessage: MESSAGES.RENTAL_PLANTS_ASSIGNED },
  });

  if (!choices.data) {
    return <LoadState isError={choices.isError} onRetry={() => void choices.refetch()} />;
  }

  const toggle = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const lines = choices.data.lines.map((line) => {
    const options = [...line.picked, ...line.free];
    return { ...line, options, count: options.filter((asset) => picked.has(asset.id)).length };
  });
  const ready = lines.every((line) => line.count === line.quantity) && Boolean(day);

  return (
    <div className="space-y-4">
      <p className="text-surface-600">{redelivering ? T.REDELIVER_HELP : T.ASSIGN_HELP}</p>
      {redelivering && Number(choices.data.redelivery_fee) > 0 ? (
        <p className="text-amber-700">
          {T.REDELIVER_FEE(formatCurrencyVND(Number(choices.data.redelivery_fee)))}
        </p>
      ) : null}
      {lines.map((line) => (
        <fieldset key={line.detail} className="space-y-2 rounded-xl border border-surface-200 p-4">
          <legend className="px-1 font-medium text-surface-900">
            {line.plant_name}
            {line.plant_size ? ` (${line.plant_size})` : ""}
            <span
              className={`ml-2 text-xs ${line.count === line.quantity ? "text-emerald-700" : "text-amber-700"}`}
            >
              {T.PICKED(line.count, line.quantity)}
            </span>
          </legend>
          {line.options.length < line.quantity ? (
            <p className="text-xs text-red-600">{T.NOT_ENOUGH_ASSETS(line.options.length)}</p>
          ) : null}
          <div className="grid gap-2 sm:grid-cols-2">
            {line.options.map((asset) => (
              <CheckboxCommon
                key={asset.id}
                label={`${asset.asset_code} · ${asset.health_display}${asset.current_location ? ` · ${asset.current_location}` : ""}`}
                checked={picked.has(asset.id)}
                disabled={!picked.has(asset.id) && line.count >= line.quantity}
                onChange={() => toggle(asset.id)}
              />
            ))}
          </div>
        </fieldset>
      ))}

      <div className="grid gap-3 sm:grid-cols-2">
        <TextFieldCommon
          type="date"
          label={T.DELIVERY_DATE}
          required
          min={todayInputValue()}
          max={choices.data.latest_delivery_date}
          value={day}
          onChange={(event) => setDay(event.target.value)}
        />
        <SelectCommon
          label={T.DELIVERY_SLOT}
          options={SLOT_OPTIONS}
          value={slot}
          onChange={(event) => setSlot(event.target.value as DeliverySlot)}
        />
      </div>

      {assign.error ? (
        <p role="alert" className="text-red-600">
          {getApiErrorMessage(assign.error)}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2 border-t border-surface-200 pt-4">
        <ButtonCommon variant="outline" disabled={assign.isPending} onClick={onBack}>
          {LABELS.contracts.BACK}
        </ButtonCommon>
        <ButtonCommon disabled={!ready} isLoading={assign.isPending} onClick={() => assign.mutate()}>
          <Truck className="h-4 w-4" aria-hidden="true" />
          {redelivering ? T.REDELIVER : T.ASSIGN_CONFIRM}
        </ButtonCommon>
      </div>
    </div>
  );
}
