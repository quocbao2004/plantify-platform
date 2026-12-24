import React, { useState, useEffect } from "react";
import { RefreshCw, CheckCircle2, ArrowRight } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { ModalCommon } from "@/components/common/ModalCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { formatCurrencyVND } from "@/utils/formatCurrency";
import { AdminReturnRequest, AdminReturnStatus, UpdateAdminReturnPayload } from "../types";
import {
  ADMIN_RETURN_STATUS_CONFIG,
  returnNextStatuses,
  ADMIN_RETURN_RESOLUTION_OPTIONS,
} from "../constants/returns";

interface AdminReturnActionModalProps {
  returnRequest: AdminReturnRequest | null;
  open: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onConfirm: (payload: UpdateAdminReturnPayload) => void;
}

const formatVndInput = (raw: string | number): string => {
  const digits = String(raw).replace(/\D/g, "");
  if (!digits) return "";
  return new Intl.NumberFormat("vi-VN").format(Number(digits));
};

const parseVndInput = (formatted: string): number =>
  Number(formatted.replace(/\D/g, ""));

export const AdminReturnActionModal: React.FC<AdminReturnActionModalProps> = ({
  returnRequest,
  open,
  isLoading = false,
  onClose,
  onConfirm,
}) => {
  const [selectedStatus, setSelectedStatus] = useState<AdminReturnStatus>("PENDING");
  const [selectedResolution, setSelectedResolution] = useState<string>("");
  const [refundAmount, setRefundAmount] = useState<string>("");
  const [adminNotes, setAdminNotes] = useState<string>("");

  useEffect(() => {
    if (returnRequest) {
      setSelectedStatus(returnRequest.status);
      setSelectedResolution(
        returnRequest.resolution_action ||
          (returnRequest.request_type === "REFUND" ? "REFUND_PAYMENT" : "RESEND_NEW_PLANT")
      );
      setRefundAmount(
        returnRequest.refund_amount
          ? formatVndInput(Math.round(Number(returnRequest.refund_amount)))
          : ""
      );
      setAdminNotes(returnRequest.admin_notes || "");
    }
  }, [returnRequest]);

  if (!returnRequest) return null;

  const currentConfig = ADMIN_RETURN_STATUS_CONFIG[returnRequest.status] ?? {
    label: returnRequest.status_display || returnRequest.status,
    variant: "default" as const,
    dotColor: "bg-surface-400",
  };

  const nextConfig = ADMIN_RETURN_STATUS_CONFIG[selectedStatus] ?? currentConfig;

  const isCancelOrder = returnRequest.request_type === "CANCEL_ORDER";
  const paidAmount = Number(returnRequest.refund_amount) || 0;
  const cancelHint =
    isCancelOrder && returnRequest.status === "PENDING" && selectedStatus === "APPROVED"
      ? paidAmount > 0
        ? LABELS.admin.RETURNS_CANCEL_APPROVE_REFUND(formatCurrencyVND(paidAmount))
        : LABELS.admin.RETURNS_CANCEL_APPROVE_UNPAID
      : "";

  const statusOptions = [
    returnRequest.status,
    ...returnNextStatuses(returnRequest),
  ].map((value) => ({ value, label: ADMIN_RETURN_STATUS_CONFIG[value].label }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isCancelOrder) {
      onConfirm({
        status: selectedStatus,
        admin_notes: adminNotes.trim() || undefined,
      });
      return;
    }
    onConfirm({
      status: selectedStatus,
      resolution_action: selectedResolution,
      refund_amount:
        selectedResolution === "REFUND_PAYMENT" ? parseVndInput(refundAmount) : 0,
      admin_notes: adminNotes.trim() || undefined,
    });
  };

  return (
    <ModalCommon
      open={open}
      onClose={onClose}
      title={isCancelOrder ? LABELS.admin.RETURNS_CANCEL_TITLE : LABELS.admin.RETURNS_MODAL_ACTION_TITLE}
      className="max-w-md w-full"
    >
      <FormCommon
        id="admin-return-action-form"
        onSubmit={handleSubmit}
        className="space-y-4 pt-2"
      >
        {/* Return Identifier & Current Status */}
        <div className="p-3.5 rounded-lg bg-surface-50 border border-surface-200/80 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-surface-500 font-medium">
              {LABELS.admin.RETURNS_LABEL_CODE}
            </span>
            <span className="font-mono font-bold text-surface-900">
              {returnRequest.return_code}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-surface-500 font-medium">
              {LABELS.admin.RETURNS_LABEL_ORDER}
            </span>
            <span className="font-mono font-medium text-surface-800">
              {returnRequest.order_code}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-surface-500 font-medium">
              {LABELS.admin.RETURNS_LABEL_STATUS}
            </span>
            <BadgeCommon
              variant={currentConfig.variant}
              size="sm"
              dot
              dotColor={currentConfig.dotColor}
            >
              {currentConfig.label}
            </BadgeCommon>
          </div>
        </div>

        {/* Status Selection */}
        <SelectCommon
          id="return-status-select"
          label={LABELS.admin.RETURNS_FILTER_STATUS}
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value as AdminReturnStatus)}
          options={statusOptions}
          className="w-full text-xs"
        />

        {/* Resolution Action Selection */}
        {!isCancelOrder && (
          <SelectCommon
            id="return-resolution-select"
            label={LABELS.admin.RETURNS_LABEL_RESOLUTION}
            value={selectedResolution}
            onChange={(e) => setSelectedResolution(e.target.value)}
            options={ADMIN_RETURN_RESOLUTION_OPTIONS}
            className="w-full text-xs"
          />
        )}

        {cancelHint && (
          <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            {cancelHint}
          </p>
        )}

        {/* Refund Amount (if resolution is refund) */}
        {!isCancelOrder && selectedResolution === "REFUND_PAYMENT" && (
          <TextFieldCommon
            id="return-refund-amount"
            label={LABELS.admin.RETURNS_LABEL_REFUND_AMOUNT}
            type="text"
            inputMode="numeric"
            value={refundAmount}
            onChange={(e) => setRefundAmount(formatVndInput(e.target.value))}
            placeholder={LABELS.admin.PLANTS_FORM_PRICE_PLACEHOLDER}
            className="text-xs font-medium"
            rightElement={
              <span className="text-xs font-medium text-surface-400 select-none">
                {LABELS.common.CURRENCY_VND_CODE}
              </span>
            }
          />
        )}

        {/* Admin Notes */}
        <TextareaCommon
          id="return-admin-notes"
          label={LABELS.admin.RETURNS_LABEL_ADMIN_NOTES}
          rows={3}
          value={adminNotes}
          onChange={(e) => setAdminNotes(e.target.value)}
          className="w-full text-xs resize-none min-h-0"
        />

        {/* Status Transition Preview */}
        {selectedStatus !== returnRequest.status && (
          <div className="p-3 rounded-lg bg-surface-50 border border-surface-200/80 flex items-center justify-between text-xs">
            <span className="text-surface-500 font-medium">
              {LABELS.admin.RETURNS_LABEL_STATUS}
            </span>
            <div className="flex items-center gap-2">
              <BadgeCommon
                variant={currentConfig.variant}
                size="sm"
                dot
                dotColor={currentConfig.dotColor}
              >
                {currentConfig.label}
              </BadgeCommon>
              <ArrowRight className="w-3.5 h-3.5 text-surface-400" />
              <BadgeCommon
                variant={nextConfig.variant}
                size="sm"
                dot
                dotColor={nextConfig.dotColor}
              >
                {nextConfig.label}
              </BadgeCommon>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-surface-200">
          <ButtonCommon
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isLoading}
          >
            {LABELS.admin.RETURNS_ACTION_CLOSE}
          </ButtonCommon>
          <ButtonCommon
            type="submit"
            variant="primary"
            size="sm"
            disabled={isLoading}
            className="flex items-center gap-1.5"
          >
            {isLoading ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            <span>{LABELS.admin.RETURNS_ACTION_CONFIRM}</span>
          </ButtonCommon>
        </div>
      </FormCommon>
    </ModalCommon>
  );
};
