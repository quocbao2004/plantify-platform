import { ModalCommon } from "@/components/common/ModalCommon";
import { LABELS } from "@/constants/labels";
import { ContractFrame } from "@/features/rentals/components/ContractFrame";
import type { ContractDocument } from "@/features/rentals/types";

const T = LABELS.contracts;

interface ContractPreviewModalProps {
  open: boolean;
  contractDocument?: ContractDocument;
  isError?: boolean;
  onClose: () => void;
}

export function ContractPreviewModal({
  open,
  contractDocument,
  isError,
  onClose,
}: ContractPreviewModalProps) {
  return (
    <ModalCommon open={open} onClose={onClose} title={T.PREVIEW_TITLE} className="contract-preview-dialog">
      {contractDocument ? (
        <ContractFrame contractDocument={contractDocument} />
      ) : (
        <p className="py-16 text-center text-sm text-surface-500">
          {isError ? T.LOAD_ERROR : LABELS.common.LOADING_DATA}
        </p>
      )}
    </ModalCommon>
  );
}
