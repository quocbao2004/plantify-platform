import React, { useEffect, useState } from "react";
import { LABELS } from "@/constants/labels";
import { ModalCommon } from "@/components/common/ModalCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { AdminShipment } from "@/features/admin/types";
import { SubmitPODPayload } from "../types";
import { ProofImageUploader } from "./ProofImageUploader";

interface StaffSubmitPODModalProps {
  shipment: AdminShipment | null;
  open: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onSubmit: (shipmentId: string, payload: SubmitPODPayload) => void;
}

export const StaffSubmitPODModal: React.FC<StaffSubmitPODModalProps> = ({
  shipment,
  open,
  isLoading = false,
  onClose,
  onSubmit,
}) => {
  const [proofImage, setProofImage] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [codCollected, setCodCollected] = useState("0");
  const [shipperNotes, setShipperNotes] = useState("");

  useEffect(() => {
    if (open && shipment) {
      setProofImage(shipment.proof_image || "");
      setCodCollected(String(Number(shipment.cod_amount) || 0));
      setShipperNotes(shipment.shipper_notes || "");
    }
  }, [open, shipment]);

  if (!shipment) return null;
  const isPrepaid = !(Number(shipment.cod_amount) > 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploading) return;
    onSubmit(shipment.id, {
      proof_image: proofImage.trim(),
      cod_collected: isPrepaid ? 0 : Math.max(0, Number(codCollected) || 0),
      shipper_notes: shipperNotes.trim(),
    });
  };

  return (
    <ModalCommon
      open={open}
      onClose={onClose}
      title={LABELS.staff.MODAL_POD_TITLE}
      className="max-w-md w-full"
    >
      <FormCommon onSubmit={handleSubmit} isSubmitting={isLoading} className="space-y-4 pt-2">
        <div className="p-3 rounded-lg bg-surface-50 border border-surface-200 text-xs space-y-1">
          <p className="font-mono font-bold text-surface-900">{shipment.ship_code}</p>
          <p className="text-surface-700">{shipment.recipient_name} · {shipment.recipient_phone}</p>
          <p className="text-surface-500">{shipment.delivery_address || shipment.shipping_address}</p>
        </div>

        <ProofImageUploader
          id="pod-proof-file"
          label="Ảnh bằng chứng giao cây (POD)"
          value={proofImage}
          onChange={setProofImage}
          onUploadingChange={setIsUploading}
          disabled={isLoading}
        />

        <div className="space-y-1">
          <TextFieldCommon
            id="pod-cod-collected"
            type="number"
            min={0}
            label="Số tiền COD đã thu (VND)"
            value={isPrepaid ? "0" : codCollected}
            onChange={(e) => setCodCollected(e.target.value)}
            disabled={isPrepaid}
            aria-describedby={isPrepaid ? "pod-cod-prepaid" : undefined}
          />
          {isPrepaid ? (
            <p id="pod-cod-prepaid" className="text-xs text-emerald-700">{LABELS.staff.POD_PREPAID}</p>
          ) : null}
        </div>

        <TextareaCommon
          id="pod-shipper-notes"
          label="Ghi chú giao nhận"
          rows={2}
          value={shipperNotes}
          onChange={(e) => setShipperNotes(e.target.value)}
          className="w-full text-xs resize-none min-h-0"
        />

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-surface-200">
          <ButtonCommon type="button" variant="outline" size="sm" onClick={onClose} disabled={isLoading || isUploading}>
            {LABELS.common.CLOSE}
          </ButtonCommon>
          <ButtonCommon type="submit" variant="primary" size="sm" disabled={isUploading} isLoading={isLoading}>
            {LABELS.staff.ACTION_SUBMIT_POD}
          </ButtonCommon>
        </div>
      </FormCommon>
    </ModalCommon>
  );
};
