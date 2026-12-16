import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import type { AdminShipment } from "@/features/admin/types";
import { getApiErrorMessage } from "@/utils/apiError";
import { staffTasksApi } from "../api/staffTasksApi";
import { STAFF_TASKS_QUERY_KEY } from "../hooks/useStaffTasks";
import { ProofImageUploader } from "./ProofImageUploader";

const T = LABELS.staff;

/** Nhân viên giao đặt cây thay thế vào chỗ cây hư, chụp ảnh rồi mang cây hư về kho. */
export function StaffReplacementModal({ shipment, onClose }: { shipment: AdminShipment | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [photo, setPhoto] = useState("");
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const replace = useMutation({
    mutationFn: staffTasksApi.completeReplacement,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STAFF_TASKS_QUERY_KEY });
      onClose();
    },
    meta: { silentError: true, successMessage: MESSAGES.STAFF_REPLACEMENT_DONE },
  });

  useEffect(() => {
    setPhoto("");
    setNotes("");
    replace.reset();
    // Chỉ làm mới khi mở cho vận đơn khác.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipment?.id]);

  const swap = shipment?.replacement;
  return (
    <ModalCommon open={Boolean(shipment)} onClose={onClose} title={T.REPLACE_TITLE} className="w-full max-w-md">
      {shipment && swap ? (
        <div className="space-y-4 pt-2 text-sm">
          <p className="font-mono text-xs font-bold text-surface-900">{shipment.ship_code}</p>
          <p className="text-surface-600">{T.REPLACE_HELP(swap.old_asset_code, swap.new_asset_code)}</p>
          <ProofImageUploader
            id={`replace-${shipment.id}`}
            label={T.REPLACE_PHOTO(swap.new_asset_code)}
            value={photo}
            onChange={setPhoto}
            onUploadingChange={setUploading}
            disabled={replace.isPending}
          />
          <TextareaCommon
            id="replace-notes"
            label={T.REPLACE_NOTES}
            rows={2}
            maxLength={1000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          {replace.error ? (
            <p role="alert" className="text-red-600">
              {getApiErrorMessage(replace.error)}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 border-t border-surface-200 pt-3">
            <ButtonCommon size="sm" variant="outline" disabled={replace.isPending} onClick={onClose}>
              {LABELS.common.CLOSE}
            </ButtonCommon>
            <ButtonCommon
              size="sm"
              disabled={!photo || uploading}
              isLoading={replace.isPending}
              onClick={() => replace.mutate({ shipmentId: shipment.id, photo, notes: notes.trim() })}
            >
              {T.ACTION_REPLACE}
            </ButtonCommon>
          </div>
        </div>
      ) : null}
    </ModalCommon>
  );
}
