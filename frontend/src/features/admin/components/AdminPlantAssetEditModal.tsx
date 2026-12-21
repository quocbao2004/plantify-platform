import React, { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { ModalCommon } from "@/components/common/ModalCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { FormCommon } from "@/components/common/FormCommon";
import {
  MANUAL_ASSET_STATUSES,
  type AdminPlantAsset,
  type AssetHealthCondition,
  type AssetStatus,
  type UpdateAdminPlantAssetPayload,
} from "../types";
import { ASSET_HEALTHS, ASSET_HEALTH_LABELS, ASSET_STATUS_CONFIG } from "../constants/assets";
import { useUpdateAdminAsset } from "../hooks/useAdminAssets";

const T = LABELS.admin;

export interface AssetSizeOption {
  id: string;
  size?: string;
}

interface AdminPlantAssetEditModalProps {
  asset: AdminPlantAsset | null;
  /** Các size của cùng loại cây; truyền vào để cho phép chuyển cây sang size khác. */
  sizes?: AssetSizeOption[];
  onClose: () => void;
}

const sizeLabel = (size?: string) => (size ? `Size ${size}` : LABELS.common.DEFAULT);

export const AdminPlantAssetEditModal: React.FC<AdminPlantAssetEditModalProps> = ({
  asset,
  sizes = [],
  onClose,
}) => {
  const { mutate: updateAsset, isPending } = useUpdateAdminAsset();
  const [status, setStatus] = useState<AssetStatus>("AVAILABLE");
  const [health, setHealth] = useState<AssetHealthCondition>("EXCELLENT");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [detailId, setDetailId] = useState("");

  useEffect(() => {
    if (!asset) return;
    setStatus(asset.status);
    setHealth(asset.health_condition);
    setLocation(asset.current_location ?? "");
    setNotes(asset.notes ?? "");
    setDetailId(asset.plant_detail);
  }, [asset]);

  if (!asset) return null;

  const statusEditable = MANUAL_ASSET_STATUSES.includes(asset.status);
  const sizeEditable = statusEditable && sizes.length > 1;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Chỉ gửi những gì đã đổi, để không đụng tới trạng thái do đơn thuê quản lý.
    const payload: UpdateAdminPlantAssetPayload = {};
    if (status !== asset.status) payload.status = status;
    if (health !== asset.health_condition) payload.health_condition = health;
    if (location.trim() !== (asset.current_location ?? "")) payload.current_location = location.trim();
    if (notes.trim() !== (asset.notes ?? "")) payload.notes = notes.trim();
    if (detailId !== asset.plant_detail) payload.plant_detail = detailId;
    if (Object.keys(payload).length === 0) {
      onClose();
      return;
    }
    updateAsset({ id: asset.id, payload }, { onSuccess: onClose });
  };

  const lockedHint = (text: string) => (
    <p className="flex items-center gap-1 text-[11px] text-surface-500">
      <Lock className="w-3 h-3" />
      {text}
    </p>
  );

  return (
    <ModalCommon open={Boolean(asset)} onClose={onClose} title={T.ASSETS_EDIT_TITLE(asset.asset_code)} className="max-w-lg w-full">
      <FormCommon onSubmit={handleSubmit} isSubmitting={isPending} className="space-y-4 pt-1">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="asset-edit-size" className="block text-xs font-semibold text-surface-700">
              {T.ASSETS_COL_SIZE}
            </label>
            <SelectCommon
              id="asset-edit-size"
              options={
                sizes.length
                  ? sizes.map((s) => ({ value: s.id, label: sizeLabel(s.size) }))
                  : [{ value: asset.plant_detail, label: sizeLabel(asset.size) }]
              }
              value={detailId}
              onChange={(e) => setDetailId(e.target.value)}
              disabled={isPending || !sizeEditable}
            />
            {!statusEditable && sizes.length > 1 && lockedHint(T.ASSETS_EDIT_SIZE_LOCKED)}
          </div>

          <div className="space-y-1">
            <label htmlFor="asset-edit-status" className="block text-xs font-semibold text-surface-700">
              {T.ASSETS_COL_STATUS}
            </label>
            <SelectCommon
              id="asset-edit-status"
              options={(statusEditable ? MANUAL_ASSET_STATUSES : [asset.status]).map((value) => ({
                value,
                label: ASSET_STATUS_CONFIG[value].label,
              }))}
              value={status}
              onChange={(e) => setStatus(e.target.value as AssetStatus)}
              disabled={isPending || !statusEditable}
            />
            {!statusEditable && lockedHint(T.ASSETS_EDIT_STATUS_LOCKED)}
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="asset-edit-health" className="block text-xs font-semibold text-surface-700">
            {T.ASSETS_COL_HEALTH}
          </label>
          <SelectCommon
            id="asset-edit-health"
            options={ASSET_HEALTHS.map((value) => ({ value, label: ASSET_HEALTH_LABELS[value] }))}
            value={health}
            onChange={(e) => setHealth(e.target.value as AssetHealthCondition)}
            disabled={isPending}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="asset-edit-location" className="block text-xs font-semibold text-surface-700">
            {T.ASSETS_COL_LOCATION}
          </label>
          <TextFieldCommon
            id="asset-edit-location"
            value={location}
            maxLength={255}
            onChange={(e) => setLocation(e.target.value)}
            placeholder={T.ASSETS_FORM_LOCATION_PLACEHOLDER}
            disabled={isPending}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="asset-edit-notes" className="block text-xs font-semibold text-surface-700">
            {T.ASSETS_EDIT_NOTES}
          </label>
          <TextareaCommon
            id="asset-edit-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={T.ASSETS_EDIT_NOTES_PLACEHOLDER}
            disabled={isPending}
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-surface-100">
          <ButtonCommon variant="outline" type="button" onClick={onClose} disabled={isPending}>
            {T.ASSETS_FORM_CANCEL}
          </ButtonCommon>
          <ButtonCommon variant="brand" type="submit" isLoading={isPending} disabled={isPending}>
            {T.ASSETS_EDIT_SAVE}
          </ButtonCommon>
        </div>
      </FormCommon>
    </ModalCommon>
  );
};
