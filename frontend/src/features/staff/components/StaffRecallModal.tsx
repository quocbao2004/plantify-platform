import { useEffect, useState } from "react";
import { ButtonCommon, ModalCommon, SelectCommon, TextareaCommon, TextFieldCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import type { AdminShipment } from "@/features/admin/types";
import { getApiErrorMessage } from "@/utils/apiError";
import { useRecall } from "../hooks/useStaffTasks";
import type { RecallItemPayload } from "../types";
import { ProofImageUploader } from "./ProofImageUploader";

const T = LABELS.staff;

interface StaffRecallModalProps {
  shipment: AdminShipment | null;
  onClose: () => void;
}

/** Nhân viên giao thu hồi cây hết hạn: ghi tình trạng, chụp ảnh từng cây rồi gửi biên bản cho khách xác nhận. */
export function StaffRecallModal({ shipment, onClose }: StaffRecallModalProps) {
  const [items, setItems] = useState<Record<string, RecallItemPayload>>({});
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(0);
  const recall = useRecall();
  const assets = shipment?.return_assets ?? [];

  useEffect(() => {
    setItems(
      Object.fromEntries(
        (shipment?.return_assets ?? []).map((asset) => [
          asset.id,
          { asset: asset.id, condition: "GOOD", photo: "", notes: "" } satisfies RecallItemPayload,
        ]),
      ),
    );
    setNotes("");
    recall.reset();
    // Chỉ làm mới khi mở cho vận đơn khác.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipment?.id]);

  const update = (id: string, patch: Partial<RecallItemPayload>) =>
    setItems((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  const rows = assets.map((asset) => items[asset.id]).filter(Boolean);
  const ready =
    rows.length === assets.length &&
    assets.length > 0 &&
    rows.every((item) => item.condition === "MISSING" || item.photo) &&
    uploading === 0;

  return (
    <ModalCommon open={Boolean(shipment)} onClose={onClose} title={T.RECALL_TITLE} className="w-full max-w-lg">
      {shipment ? (
        <div className="space-y-4 pt-2 text-sm">
          <div className="space-y-1 rounded-lg border border-surface-200 bg-surface-50 p-3 text-xs">
            <p className="font-mono font-bold text-surface-900">{shipment.ship_code}</p>
            <p className="text-surface-700">
              {shipment.recipient_name} · {shipment.recipient_phone}
            </p>
            <p className="text-surface-500">{shipment.delivery_address}</p>
          </div>
          <p className="text-surface-600">{T.RECALL_HELP}</p>

          {assets.map((asset) => {
            const item = items[asset.id];
            if (!item) return null;
            return (
              <fieldset key={asset.id} className="space-y-2 rounded-lg border border-surface-200 p-3">
                <legend className="px-1 font-medium text-surface-900">{T.RECALL_PLANT(asset.asset_code, asset.plant_name)}</legend>
                <SelectCommon
                  id={`recall-condition-${asset.id}`}
                  label={T.RECALL_CONDITION}
                  value={item.condition}
                  onChange={(event) =>
                    update(asset.id, { condition: event.target.value as RecallItemPayload["condition"] })
                  }
                  options={T.RECALL_CONDITIONS}
                />
                {item.condition === "MISSING" ? null : (
                  <ProofImageUploader
                    id={`recall-photo-${asset.id}`}
                    label={T.RECALL_PHOTO}
                    value={item.photo}
                    onChange={(url) => update(asset.id, { photo: url })}
                    onUploadingChange={(busy) => setUploading((count) => Math.max(0, count + (busy ? 1 : -1)))}
                    disabled={recall.isPending}
                  />
                )}
                <TextFieldCommon
                  id={`recall-notes-${asset.id}`}
                  label={T.RECALL_PLANT_NOTES}
                  maxLength={500}
                  value={item.notes}
                  onChange={(event) => update(asset.id, { notes: event.target.value })}
                />
              </fieldset>
            );
          })}

          <TextareaCommon
            id="recall-notes"
            label={T.RECALL_NOTES}
            rows={2}
            maxLength={1000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />

          {recall.error ? (
            <p role="alert" className="text-red-600">
              {getApiErrorMessage(recall.error)}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-surface-200 pt-3">
            <ButtonCommon variant="outline" size="sm" disabled={recall.isPending} onClick={onClose}>
              {LABELS.common.CLOSE}
            </ButtonCommon>
            <ButtonCommon
              size="sm"
              disabled={!ready}
              isLoading={recall.isPending}
              onClick={() =>
                recall.mutate(
                  {
                    shipmentId: shipment.id,
                    items: rows.map((item) => ({
                      ...item,
                      photo: item.condition === "MISSING" ? "" : item.photo,
                      notes: item.notes.trim(),
                    })),
                    notes: notes.trim(),
                  },
                  { onSuccess: onClose },
                )
              }
            >
              {T.RECALL_SUBMIT}
            </ButtonCommon>
          </div>
        </div>
      ) : null}
    </ModalCommon>
  );
}
