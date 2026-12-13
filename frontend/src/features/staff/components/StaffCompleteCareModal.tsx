import React, { useEffect, useState } from "react";
import { LABELS } from "@/constants/labels";
import { ModalCommon } from "@/components/common/ModalCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { AdminMaintenanceTask, MaintenanceHealthStatus } from "@/features/admin/types";
import { CompleteCarePayload } from "../types";
import { ProofImageUploader } from "./ProofImageUploader";

interface StaffCompleteCareModalProps {
  task: AdminMaintenanceTask | null;
  open: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onSubmit: (taskId: string, payload: CompleteCarePayload) => void;
}

const HEALTH_OPTIONS = [
  { value: "GOOD", label: "Cây khỏe mạnh (GOOD)" },
  { value: "NEEDS_CARE", label: "Cần chăm sóc bổ sung (NEEDS_CARE)" },
  { value: "DAMAGED", label: "Hư hại / Cần đổi cây (DAMAGED)" },
];

export const StaffCompleteCareModal: React.FC<StaffCompleteCareModalProps> = ({
  task,
  open,
  isLoading = false,
  onClose,
  onSubmit,
}) => {
  const [healthStatus, setHealthStatus] = useState<MaintenanceHealthStatus>("GOOD");
  const [proofImage, setProofImage] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (open && task) {
      setHealthStatus(task.health_status || "GOOD");
      setProofImage(task.proof_image || "");
      setNotes(task.notes || "");
    }
  }, [open, task]);

  if (!task) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploading) return;
    onSubmit(task.id, {
      health_status: healthStatus,
      proof_image: proofImage.trim() || undefined,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <ModalCommon
      open={open}
      onClose={onClose}
      title={LABELS.staff.MODAL_CARE_TITLE}
      className="max-w-md w-full"
    >
      <FormCommon onSubmit={handleSubmit} isSubmitting={isLoading} className="space-y-4 pt-2">
        <div className="p-3 rounded-lg bg-surface-50 border border-surface-200 text-xs space-y-1">
          <p className="font-mono font-bold text-surface-900">{task.task_code} · {task.contract_code}</p>
          <p className="text-surface-700 font-medium">{task.title}</p>
          <p className="text-surface-500">{task.recipient_name} · {task.delivery_address}</p>
        </div>

        <SelectCommon
          id="care-health-status"
          label="Đánh giá sức khỏe cây"
          value={healthStatus}
          onChange={(e) => setHealthStatus(e.target.value as MaintenanceHealthStatus)}
          options={HEALTH_OPTIONS}
          className="w-full text-xs"
        />

        <ProofImageUploader
          id="care-proof-file"
          label="Ảnh sau chăm sóc"
          value={proofImage}
          onChange={setProofImage}
          onUploadingChange={setIsUploading}
          disabled={isLoading}
        />

        <TextareaCommon
          id="care-notes"
          label="Ghi chú báo cáo"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full text-xs resize-none min-h-0"
        />

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-surface-200">
          <ButtonCommon type="button" variant="outline" size="sm" onClick={onClose} disabled={isLoading || isUploading}>
            {LABELS.common.CLOSE}
          </ButtonCommon>
          <ButtonCommon type="submit" variant="primary" size="sm" disabled={isUploading} isLoading={isLoading}>
            {LABELS.staff.ACTION_COMPLETE_CARE}
          </ButtonCommon>
        </div>
      </FormCommon>
    </ModalCommon>
  );
};
