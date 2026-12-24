import React, { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { notify } from "@/services/notifications";
import { formatCurrencyVND } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { orderApi } from "../api/orderApi";
import {
  USER_RETURN_MAX_PROOF_IMAGES,
  USER_RETURN_PROOF_ACCEPT,
  USER_RETURN_REASON_OPTIONS,
  USER_RETURN_TYPE_OPTIONS,
} from "../constants/orders";
import type {
  CreateReturnRequestPayload,
  Order,
  ReturnRequestReason,
  ReturnRequestType,
} from "../types";
import { mediaUrl } from "@/utils/mediaUrl";

interface UserReturnRequestModalProps {
  order: Order | null;
  open: boolean;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateReturnRequestPayload) => void;
}

export const UserReturnRequestModal: React.FC<UserReturnRequestModalProps> = ({
  order,
  open,
  isSubmitting = false,
  onClose,
  onSubmit,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedDetailId, setSelectedDetailId] = useState<string>("");
  const [quantity, setQuantity] = useState<number>(1);
  const [requestType, setRequestType] = useState<ReturnRequestType>("EXCHANGE");
  const [reason, setReason] = useState<ReturnRequestReason>("DAMAGED_TRANSIT");
  const [customerNotes, setCustomerNotes] = useState<string>("");
  const [proofImages, setProofImages] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState<boolean>(false);

  useEffect(() => {
    if (order && open) {
      const firstItem = order.details[0];
      setSelectedDetailId(firstItem?.id ?? "");
      setQuantity(1);
      setRequestType("EXCHANGE");
      setReason("DAMAGED_TRANSIT");
      setCustomerNotes("");
      setProofImages([]);
    }
  }, [order, open]);

  if (!order) return null;

  const selectedItem =
    order.details.find((d) => d.id === selectedDetailId) ?? order.details[0];
  const maxQuantity = selectedItem?.quantity ?? 1;

  const itemOptions = order.details.map((item) => {
    const size = item.plant_size || item.plant_detail_info?.size || "";
    const sizeText = size ? ` (${LABELS.orders.SIZE_PREFIX(size)})` : "";
    return {
      value: item.id,
      label: `${item.plant_name}${sizeText} × ${item.quantity} — ${formatCurrencyVND(
        Number(item.unit_price)
      )}`,
    };
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    const remainingSlots = USER_RETURN_MAX_PROOF_IMAGES - proofImages.length;
    const filesToUpload = files.slice(0, remainingSlots);
    if (!filesToUpload.length) return;

    setIsUploading(true);
    try {
      for (const file of filesToUpload) {
        const url = await orderApi.uploadReturnProof(file);
        setProofImages((prev) => [...prev, url]);
      }
    } catch (error) {
      notify.error(getApiErrorMessage(error, MESSAGES.RETURN_PROOF_UPLOAD_ERROR));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveImage = (index: number) => {
    setProofImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    onSubmit({
      order: order.id,
      order_detail: selectedItem.id,
      request_type: requestType,
      reason,
      quantity: Math.min(Math.max(1, quantity), maxQuantity),
      customer_notes: customerNotes.trim(),
      proof_images: proofImages,
    });
  };

  return (
    <ModalCommon
      open={open}
      onClose={onClose}
      title={LABELS.orders.RETURN_MODAL_TITLE}
      className="max-w-lg w-full"
    >
      <FormCommon onSubmit={handleSubmit} className="space-y-4 pt-1">
        <SelectCommon
          label={LABELS.orders.RETURN_SELECT_ITEM}
          options={itemOptions}
          value={selectedDetailId}
          onChange={(e) => {
            setSelectedDetailId(e.target.value);
            setQuantity(1);
          }}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <TextFieldCommon
            label={LABELS.orders.RETURN_QTY_LABEL}
            type="number"
            min={1}
            max={maxQuantity}
            value={quantity}
            onChange={(e) => {
              const next = parseInt(e.target.value, 10);
              setQuantity(Number.isNaN(next) ? 1 : Math.min(Math.max(1, next), maxQuantity));
            }}
          />

          <SelectCommon
            label={LABELS.orders.RETURN_TYPE_LABEL}
            options={USER_RETURN_TYPE_OPTIONS}
            value={requestType}
            onChange={(e) => setRequestType(e.target.value as ReturnRequestType)}
          />
        </div>

        <SelectCommon
          label={LABELS.orders.RETURN_REASON_LABEL}
          options={USER_RETURN_REASON_OPTIONS}
          value={reason}
          onChange={(e) => setReason(e.target.value as ReturnRequestReason)}
        />

        <TextareaCommon
          label={LABELS.orders.RETURN_NOTES_LABEL}
          placeholder={LABELS.orders.RETURN_NOTES_PLACEHOLDER}
          rows={3}
          maxLength={1000}
          value={customerNotes}
          onChange={(e) => setCustomerNotes(e.target.value)}
        />

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-surface-700">
              {LABELS.orders.RETURN_PROOF_LABEL}
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept={USER_RETURN_PROOF_ACCEPT}
              multiple
              className="hidden"
              onChange={handleFileChange}
            />
            {proofImages.length < USER_RETURN_MAX_PROOF_IMAGES && (
              <ButtonCommon
                type="button"
                variant="outline"
                size="sm"
                isLoading={isUploading}
                disabled={isUploading || isSubmitting}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {isUploading
                  ? LABELS.orders.RETURN_PROOF_UPLOADING
                  : LABELS.orders.RETURN_PROOF_UPLOAD_BTN}
              </ButtonCommon>
            )}
          </div>

          {proofImages.length > 0 && (
            <div className="grid grid-cols-4 gap-2">
              {proofImages.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  className="relative group rounded-lg overflow-hidden border border-surface-200 aspect-square bg-surface-50"
                >
                  <img
                    src={mediaUrl(url)}
                    alt={`${LABELS.orders.RETURN_PROOF_LABEL} ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <ButtonCommon
                    type="button"
                    variant="unstyled"
                    size="unstyled"
                    aria-label={LABELS.orders.RETURN_PROOF_REMOVE}
                    title={LABELS.orders.RETURN_PROOF_REMOVE}
                    onClick={() => handleRemoveImage(idx)}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
                  >
                    <X className="w-3 h-3" />
                  </ButtonCommon>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-surface-100">
          <ButtonCommon
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isSubmitting || isUploading}
          >
            {LABELS.orders.CANCEL_DISMISS}
          </ButtonCommon>
          <ButtonCommon
            type="submit"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
            disabled={isUploading || !selectedItem}
          >
            {LABELS.orders.RETURN_SUBMIT}
          </ButtonCommon>
        </div>
      </FormCommon>
    </ModalCommon>
  );
};
