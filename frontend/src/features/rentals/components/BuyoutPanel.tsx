import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ButtonCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import type { RentalBuyout } from "@/features/admin/types/buyout";
import { formatCurrencyVND } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { notify } from "@/services/notifications";
import { rentalsApi } from "../api/rentalsApi";

const T = LABELS.rentals;
const money = (value: string | number) => formatCurrencyVND(Number(value));

/** Mua lại cây đang thuê (BR-22): chọn cây, trả qua VNPay hoặc cấn trừ vào cọc. */
export function BuyoutPanel({ contractId }: { contractId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["rental-buyout", contractId];
  const quote = useQuery({ queryKey, queryFn: () => rentalsApi.buyoutQuote(contractId), meta: { silentError: true } });
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [choice, setChoice] = useState<"VNPAY" | "DEPOSIT">("VNPAY");

  const done = () => {
    notify.success(MESSAGES.BUYOUT_DONE);
    setOpen(false);
    setChosen([]);
    void queryClient.invalidateQueries({ queryKey });
    void queryClient.invalidateQueries({ queryKey: ["user-rentals"] });
  };
  const request = useMutation({
    mutationFn: rentalsApi.requestBuyout,
    onSuccess: (data) => (data.payment_url ? window.location.assign(data.payment_url) : done()),
    meta: { silentError: true },
  });
  const pay = useMutation({
    mutationFn: rentalsApi.payBuyout,
    onSuccess: (url) => window.location.assign(url),
    meta: { silentError: true },
  });

  const data = quote.data;
  if (!data) return null;
  const available = data.plants.filter((plant) => plant.can_buy);
  const rentOnly = data.plants.filter((plant) => !plant.bought_out && !plant.can_buy);
  const total = data.plants
    .filter((plant) => chosen.includes(plant.asset))
    .reduce((sum, plant) => sum + Number(plant.price), 0);
  const depositEnough = total <= Number(data.deposit_available);
  const method = choice === "DEPOSIT" && !depositEnough ? "VNPAY" : choice;
  const pending = data.buyouts.find((buyout) => buyout.status === "PENDING_PAYMENT");
  const completed = data.buyouts.filter((buyout) => buyout.status === "COMPLETED");
  const error = request.error ?? pay.error;
  const toggle = (id: string) =>
    setChosen((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  return (
    <section aria-label={T.BUYOUT_TITLE} className="space-y-3 rounded-xl border border-surface-200 bg-white p-4 text-sm">
      <div>
        <h3 className="font-semibold text-surface-900">{T.BUYOUT_TITLE}</h3>
        {available.length > 0 ? <p className="text-xs text-surface-500">{T.BUYOUT_HELP}</p> : null}
      </div>

      {completed.map((buyout) => (
        <BuyoutLine key={buyout.id} buyout={buyout} />
      ))}

      {pending ? (
        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800">
          <p>
            {T.BUYOUT_PENDING(pending.items.map((item) => item.asset_code).join(", "), money(pending.amount))}
          </p>
          <ButtonCommon size="sm" isLoading={pay.isPending} onClick={() => pay.mutate(pending.id)}>
            {T.BUYOUT_PAY}
          </ButtonCommon>
        </div>
      ) : null}

      {rentOnly.length > 0 ? (
        <p className="text-xs text-surface-600">
          {T.BUYOUT_RENT_ONLY(rentOnly.map((plant) => plant.asset_code).join(", "))}
        </p>
      ) : null}

      {available.length === 0 ? null : !open ? (
        <ButtonCommon size="sm" variant="outline" onClick={() => setOpen(true)}>
          {T.BUYOUT_START}
        </ButtonCommon>
      ) : (
        <div className="space-y-3">
          <ul className="divide-y divide-surface-100 rounded-lg border border-surface-200">
            {available.map((plant) => (
              <li key={plant.asset}>
                <label className="flex cursor-pointer items-start gap-3 p-3">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={chosen.includes(plant.asset)}
                    onChange={() => toggle(plant.asset)}
                  />
                  <span className="flex-1">
                    <span className="block font-medium text-surface-900">
                      {plant.asset_code} · {plant.plant_name} ({plant.size})
                    </span>
                    <span className="block text-xs text-surface-500">
                      {T.BUYOUT_FORMULA(money(plant.sale_price), money(plant.rent_paid))}
                    </span>
                  </span>
                  <span className="font-semibold text-surface-900">{money(plant.price)}</span>
                </label>
              </li>
            ))}
          </ul>

          <fieldset className="space-y-1">
            <legend className="mb-1 font-medium text-surface-800">{T.BUYOUT_METHOD}</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name={`buyout-${contractId}`} checked={method === "VNPAY"} onChange={() => setChoice("VNPAY")} />
              {T.BUYOUT_VNPAY}
            </label>
            <label className={`flex items-center gap-2 ${depositEnough ? "" : "text-surface-400"}`}>
              <input
                type="radio"
                name={`buyout-${contractId}`}
                disabled={!depositEnough}
                checked={method === "DEPOSIT"}
                onChange={() => setChoice("DEPOSIT")}
              />
              {T.BUYOUT_DEPOSIT(money(data.deposit_available))}
            </label>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-surface-900">{T.BUYOUT_TOTAL(money(total))}</p>
            <div className="flex gap-2">
              <ButtonCommon size="sm" variant="outline" onClick={() => setOpen(false)}>
                {T.BUYOUT_CANCEL}
              </ButtonCommon>
              <ButtonCommon
                size="sm"
                disabled={chosen.length === 0}
                isLoading={request.isPending}
                onClick={() => request.mutate({ contractId, assets: chosen, payment_choice: method })}
              >
                {method === "VNPAY" ? T.BUYOUT_SUBMIT_VNPAY : T.BUYOUT_SUBMIT_DEPOSIT}
              </ButtonCommon>
            </div>
          </div>
          {chosen.length === data.plants.filter((plant) => !plant.bought_out).length ? (
            <p className="text-xs text-surface-500">{T.BUYOUT_ALL_NOTE}</p>
          ) : null}
        </div>
      )}

      {error ? (
        <p role="alert" className="text-xs text-rose-600">
          {getApiErrorMessage(error)}
        </p>
      ) : null}
    </section>
  );
}

function BuyoutLine({ buyout }: { buyout: RentalBuyout }) {
  return (
    <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">
      {T.BUYOUT_DONE_LINE(
        buyout.items.map((item) => item.asset_code).join(", "),
        money(buyout.amount),
        buyout.payment_choice_display,
      )}
    </p>
  );
}
