import { useRef } from "react";
import { Printer } from "lucide-react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { LABELS } from "@/constants/labels";
import type { ContractDocument } from "../../types";
import { buildContractPage } from "./contractPrint";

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
  const frameRef = useRef<HTMLIFrameElement>(null);

  return (
    <ModalCommon open={open} onClose={onClose} title={T.PREVIEW_TITLE} className="contract-preview-dialog">
      {contractDocument ? (
        <div className="space-y-3">
          {/* Không có allow-scripts: trang in chỉ chứa văn bản. */}
          <iframe
            ref={frameRef}
            title={T.PREVIEW_FRAME}
            sandbox="allow-same-origin allow-modals"
            srcDoc={buildContractPage(contractDocument)}
            className="h-[65vh] w-full rounded-lg border border-surface-200"
          />
          <div className="flex justify-end">
            <ButtonCommon onClick={() => frameRef.current?.contentWindow?.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              {T.PRINT}
            </ButtonCommon>
          </div>
        </div>
      ) : (
        <p className="py-16 text-center text-sm text-surface-500">
          {isError ? T.LOAD_ERROR : LABELS.common.LOADING_DATA}
        </p>
      )}
    </ModalCommon>
  );
}
