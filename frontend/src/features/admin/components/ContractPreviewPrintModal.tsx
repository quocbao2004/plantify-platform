import React from "react";
import { Printer } from "lucide-react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { LABELS } from "@/constants/labels";
import type { AdminContractTemplate, AdminRentalContract } from "../types";

interface ContractPreviewPrintModalProps {
  contract: AdminRentalContract | null;
  template?: AdminContractTemplate | null;
  open: boolean;
  onClose: () => void;
}

export const ContractPreviewPrintModal: React.FC<
  ContractPreviewPrintModalProps
> = ({ contract, template, open, onClose }) => {
  if (!contract) return null;

  const handlePrint = () => {
    const printWindow = window.open("", "_blank", "width=900,height=1100");
    if (!printWindow) {
      window.print();
      return;
    }
    const headerHtml = template?.header_text
      ? `<div style="border-bottom:1px solid #d1d5db;padding-bottom:8px;margin-bottom:16px;font-size:11px;color:#6b7280;text-align:center;">${template.header_text}</div>`
      : "";
    const footerHtml = template?.footer_text
      ? `<div style="border-top:1px solid #d1d5db;padding-top:8px;margin-top:24px;font-size:11px;color:#6b7280;text-align:center;">${template.footer_text}</div>`
      : "";

    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${contract.contract_code}</title>
          <style>
            @page { size: A4; margin: 18mm; }
            body { font-family: 'Times New Roman', serif; color: #111827; margin: 0; }
          </style>
        </head>
        <body>
          ${headerHtml}
          ${contract.terms_and_conditions || ""}
          ${footerHtml}
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  return (
    <ModalCommon
      open={open}
      onClose={onClose}
      title={LABELS.admin.CONTRACTS_MODAL_PREVIEW_TITLE}
      className="max-w-4xl w-full"
    >
      <div className="space-y-4">
        <div className="max-h-[68vh] overflow-y-auto rounded-xl border border-surface-200 bg-surface-50 p-4">
          <div className="mx-auto max-w-[210mm] bg-white p-8 shadow-sm border border-surface-200 space-y-4">
            {template?.header_text && (
              <div className="border-b border-surface-200 pb-2 text-center text-[11px] text-surface-500">
                {template.header_text}
              </div>
            )}
            <div
              className="text-sm leading-relaxed"
              dangerouslySetInnerHTML={{
                __html: contract.terms_and_conditions || "",
              }}
            />
            {template?.footer_text && (
              <div className="border-t border-surface-200 pt-2 text-center text-[11px] text-surface-500">
                {template.footer_text}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-surface-100">
          <ButtonCommon variant="outline" size="sm" onClick={onClose}>
            {LABELS.common.CLOSE}
          </ButtonCommon>
          <ButtonCommon variant="primary" size="sm" onClick={handlePrint}>
            <Printer className="w-3.5 h-3.5" />
            {LABELS.admin.CONTRACTS_ACTION_PRINT}
          </ButtonCommon>
        </div>
      </div>
    </ModalCommon>
  );
};
