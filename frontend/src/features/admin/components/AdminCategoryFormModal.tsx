import React, { useState, useEffect, useRef } from "react";
import { LABELS } from "@/constants/labels";
import { MESSAGES, VALIDATION_MESSAGES } from "@/constants/messages";
import { ModalCommon } from "@/components/common/ModalCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { CheckboxCommon } from "@/components/common/CheckboxCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { AdminCategory, CreateAdminCategoryPayload } from "../types";
import { adminPlantsApi } from "../api/adminPlantsApi";
import { mediaUrl } from "@/utils/mediaUrl";

interface AdminCategoryFormModalProps {
  category: AdminCategory | null; // null means create mode, object means edit mode
  open: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateAdminCategoryPayload) => void;
}

export const AdminCategoryFormModal: React.FC<AdminCategoryFormModalProps> = ({
  category,
  open,
  isLoading = false,
  onClose,
  onSubmit,
}) => {
  const isEditMode = Boolean(category);

  const [formData, setFormData] = useState<CreateAdminCategoryPayload>({
    name: "",
    description: "",
    image_url: "",
    sort_order: 0,
    is_active: true,
  });

  const [errors, setErrors] = useState<{
    name?: string;
  }>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [failedPreview, setFailedPreview] = useState("");

  useEffect(() => {
    if (category) {
      setFormData({
        name: category.name || "",
        description: category.description || "",
        image_url: category.image_url || "",
        sort_order: category.sort_order ?? 0,
        is_active: category.is_active,
      });
    } else {
      setFormData({
        name: "",
        description: "",
        image_url: "",
        sort_order: 0,
        is_active: true,
      });
    }
    setErrors({});
    setImageError(null);
    setFailedPreview("");
  }, [category, open]);

  const handleImageUpload = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setImageError(MESSAGES.IMAGE_TYPE_INVALID);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setImageError(MESSAGES.IMAGE_SIZE_EXCEEDED);
      return;
    }
    setImageError(null);
    setIsUploading(true);
    try {
      const result = await adminPlantsApi.uploadImage(file);
      const url = result.relative_url || result.url;
      if (!url) throw new Error(MESSAGES.IMAGE_UPLOAD_FAILED);
      setFormData((prev) => ({ ...prev, image_url: url }));
      setFailedPreview("");
    } catch {
      setImageError(MESSAGES.IMAGE_UPLOAD_FAILED);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: { name?: string } = {};
    if (!formData.name.trim()) {
      newErrors.name = VALIDATION_MESSAGES.REQUIRED(LABELS.admin.CATEGORIES_FORM_NAME);
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    onSubmit({
      ...formData,
      name: formData.name.trim(),
      description: formData.description?.trim() || "",
      image_url: formData.image_url?.trim() || "",
      sort_order: Number(formData.sort_order) || 0,
    });
  };

  return (
    <ModalCommon
      open={open}
      onClose={onClose}
      title={
        isEditMode
          ? LABELS.admin.CATEGORIES_MODAL_EDIT_TITLE
          : LABELS.admin.CATEGORIES_MODAL_ADD_TITLE
      }
    >
      <FormCommon onSubmit={handleSubmit} className="space-y-4 pt-1">
        {/* Tên danh mục */}
        <TextFieldCommon
          label={LABELS.admin.CATEGORIES_FORM_NAME}
          id="category-name"
          placeholder={LABELS.admin.CATEGORIES_FORM_NAME_PLACEHOLDER}
          value={formData.name}
          onChange={(e) => {
            setFormData((prev) => ({ ...prev, name: e.target.value }));
            if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
          }}
          error={errors.name}
          required
          autoFocus
        />

        {/* Thứ tự ưu tiên */}
        <TextFieldCommon
          label={LABELS.admin.CATEGORIES_FORM_SORT_ORDER}
          id="category-sort-order"
          type="number"
          placeholder={LABELS.admin.CATEGORIES_FORM_SORT_ORDER_PLACEHOLDER}
          value={String(formData.sort_order ?? 0)}
          onChange={(e) =>
            setFormData((prev) => ({
              ...prev,
              sort_order: Math.max(0, parseInt(e.target.value, 10) || 0),
            }))
          }
        />

        {/* Mô tả */}
        <TextareaCommon
          id="category-description"
          label={LABELS.admin.CATEGORIES_FORM_DESCRIPTION}
          rows={3}
          placeholder={LABELS.admin.CATEGORIES_FORM_DESCRIPTION_PLACEHOLDER}
          value={formData.description || ""}
          onChange={(e) =>
            setFormData((prev) => ({ ...prev, description: e.target.value }))
          }
          className="w-full text-xs"
        />

        {/* Ảnh danh mục */}
        <div className="space-y-2">
          <TextFieldCommon
            label={LABELS.admin.CATEGORIES_FORM_IMAGE}
            placeholder={LABELS.admin.CATEGORIES_FORM_IMAGE_PLACEHOLDER}
            value={formData.image_url || ""}
            maxLength={500}
            disabled={isLoading || isUploading}
            onChange={(event) => {
              setFormData((prev) => ({ ...prev, image_url: event.target.value }));
              setImageError(null);
              setFailedPreview("");
            }}
            error={imageError || undefined}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleImageUpload(file);
              event.target.value = "";
            }}
          />
          <div className="flex flex-wrap gap-2">
            <ButtonCommon type="button" variant="outline" size="sm" isLoading={isUploading}
              disabled={isLoading || isUploading} onClick={() => fileInputRef.current?.click()}>
              {LABELS.admin.CATEGORIES_FORM_IMAGE_UPLOAD}
            </ButtonCommon>
            {formData.image_url && (
              <ButtonCommon type="button" variant="ghost" size="sm" disabled={isLoading || isUploading}
                onClick={() => {
                  setFormData((prev) => ({ ...prev, image_url: "" }));
                  setImageError(null);
                  setFailedPreview("");
                }}>
                {LABELS.admin.CATEGORIES_FORM_IMAGE_REMOVE}
              </ButtonCommon>
            )}
          </div>
          {formData.image_url?.trim() && failedPreview !== formData.image_url.trim() && (
            <img src={mediaUrl(formData.image_url.trim())} alt={LABELS.admin.CATEGORIES_FORM_IMAGE_PREVIEW}
              className="h-24 w-24 rounded-lg border border-surface-200 object-cover"
              onError={() => setFailedPreview(formData.image_url?.trim() || "")}
            />
          )}
          {failedPreview && (
            <p className="text-xs text-red-600">{MESSAGES.IMAGE_URL_INVALID}</p>
          )}
        </div>

        {/* Trạng thái hoạt động */}
        <div className="pt-1">
          <CheckboxCommon
            label={LABELS.admin.CATEGORIES_FORM_STATUS}
            checked={formData.is_active ?? true}
            onChange={(checked) =>
              setFormData((prev) => ({ ...prev, is_active: checked }))
            }
          />
        </div>

        {/* Nút hành động */}
        <div className="flex items-center justify-end gap-2 pt-4 border-t border-surface-100">
          <ButtonCommon
            variant="outline"
            type="button"
            onClick={onClose}
            disabled={isLoading || isUploading}
          >
            {LABELS.admin.CATEGORIES_FORM_CANCEL}
          </ButtonCommon>
          <ButtonCommon
            variant="brand"
            type="submit"
            isLoading={isLoading}
            disabled={isLoading || isUploading}
          >
            {LABELS.admin.CATEGORIES_FORM_SAVE}
          </ButtonCommon>
        </div>
      </FormCommon>
    </ModalCommon>
  );
};
