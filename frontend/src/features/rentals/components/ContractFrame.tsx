import { useRef } from "react";
import { Printer } from "lucide-react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { LABELS } from "@/constants/labels";
import type { ContractDocument } from "../types";
import { buildContractPage } from "./contractPrint";

const T = LABELS.contracts;

/** Bản in hợp đồng kèm nút in / lưu PDF. */
export function ContractFrame({ contractDocument }: { contractDocument: ContractDocument }) {
  const frameRef = useRef<HTMLIFrameElement>(null);

  return (
    <div className="space-y-3">
      {/* Không có allow-scripts: trang in chỉ chứa văn bản. */}
      <iframe
        ref={frameRef}
        title={T.PREVIEW_FRAME}
        sandbox="allow-same-origin allow-modals allow-scripts"
        srcDoc={buildContractPage(contractDocument)}
        className="h-[65vh] w-full rounded-lg border border-surface-200"
      />
      <div className="flex justify-end">
        <ButtonCommon
          variant="outline"
          onClick={() => frameRef.current?.contentWindow?.print()}
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          {T.PRINT}
        </ButtonCommon>
      </div>
    </div>
  );
}
