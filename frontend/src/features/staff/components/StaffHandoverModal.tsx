import { useEffect, useState } from "react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { LABELS } from "@/constants/labels";
import type { AdminShipment } from "@/features/admin/types";
import { formatCurrencyVND } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { useCreateHandover } from "../hooks/useStaffTasks";
import { ProofImageUploader } from "./ProofImageUploader";

const T = LABELS.staff;

interface StaffHandoverModalProps {
  shipment: AdminShipment | null;
  onClose: () => void;
}

/** Nhân viên giao chụp một ảnh các cây tại vị trí đặt rồi gửi biên bản để khách xác nhận trên web. */
export function StaffHandoverModal({ shipment, onClose }: StaffHandoverModalProps) {
  const [photo, setPhoto] = useState("");
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(0);
  const handover = useCreateHandover();

  useEffect(() => {
    setPhoto("");
    setNotes("");
    handover.reset();
    // Chỉ làm mới khi mở cho vận đơn khác.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipment?.id]);

  const assets = shipment?.handover_assets ?? [];
  const ready = assets.length > 0 && Boolean(photo) && uploading === 0;

  return (
    <ModalCommon open={Boolean(shipment)} onClose={onClose} title={T.HANDOVER_TITLE} className="w-full max-w-lg">
      {shipment ? (
        <div className="space-y-4 pt-2 text-sm">
          <div className="space-y-1 rounded-lg border border-surface-200 bg-surface-50 p-3 text-xs">
            <p className="font-mono font-bold text-surface-900">{shipment.ship_code}</p>
            <p className="text-surface-700">
              {shipment.recipient_name} · {shipment.recipient_phone}
            </p>
            <p className="text-surface-500">{shipment.delivery_address}</p>
          </div>
          <p className="text-surface-600">{T.HANDOVER_HELP}</p>
          {Number(shipment.cod_amount) > 0 ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 font-medium text-amber-800">
              {T.HANDOVER_COLLECT_FEE(formatCurrencyVND(Number(shipment.cod_amount)))}
            </p>
          ) : null}

          <div className="space-y-1">
            <p className="text-xs font-medium text-surface-700">{T.HANDOVER_PLANTS(assets.length)}</p>
            <ul className="space-y-0.5 rounded-lg border border-surface-200 p-2 text-xs text-surface-600">
              {assets.map((asset) => (
                <li key={asset.id}>
                  <span className="font-mono text-surface-900">{asset.asset_code}</span> · {asset.plant_name}
                </li>
              ))}
            </ul>
          </div>

          <ProofImageUploader
            id={`handover-${shipment.id}`}
            label={T.HANDOVER_PHOTO}
            value={photo}
            onChange={setPhoto}
            onUploadingChange={(busy) => setUploading((count) => Math.max(0, count + (busy ? 1 : -1)))}
            disabled={handover.isPending}
          />

          <TextareaCommon
            id="handover-notes"
            label={T.HANDOVER_NOTES}
            rows={2}
            maxLength={1000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />

          {handover.error ? (
            <p role="alert" className="text-red-600">
              {getApiErrorMessage(handover.error)}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-surface-200 pt-3">
            <ButtonCommon variant="outline" size="sm" disabled={handover.isPending} onClick={onClose}>
              {LABELS.common.CLOSE}
            </ButtonCommon>
            <ButtonCommon
              size="sm"
              disabled={!ready}
              isLoading={handover.isPending}
              onClick={() =>
                handover.mutate(
                  { shipmentId: shipment.id, photo, notes: notes.trim() },
                  { onSuccess: onClose },
                )
              }
            >
              {T.HANDOVER_SUBMIT}
            </ButtonCommon>
          </div>
        </div>
      ) : null}
    </ModalCommon>
  );
}
