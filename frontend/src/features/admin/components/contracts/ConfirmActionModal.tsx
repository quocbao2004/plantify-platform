import type { ReactNode } from "react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { LABELS } from "@/constants/labels";

interface ConfirmActionModalProps {
  open: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  danger?: boolean;
  isLoading?: boolean;
  children?: ReactNode;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmActionModal({
  open,
  title,
  text,
  confirmLabel,
  danger,
  isLoading,
  children,
  onConfirm,
  onClose,
}: ConfirmActionModalProps) {
  return (
    <ModalCommon open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        <p className="text-sm text-surface-600">{text}</p>
        {children}
        <div className="flex justify-end gap-2">
          <ButtonCommon variant="outline" onClick={onClose}>
            {LABELS.contracts.CANCEL}
          </ButtonCommon>
          <ButtonCommon
            variant={danger ? "danger" : "primary"}
            isLoading={isLoading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </ButtonCommon>
        </div>
      </div>
    </ModalCommon>
  );
}
