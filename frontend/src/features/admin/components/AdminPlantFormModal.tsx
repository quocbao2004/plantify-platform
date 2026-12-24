import React, { useState, useEffect, useRef } from "react";
import { Plus, UploadCloud, X, Link2, Loader2, CheckCircle2 } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { MESSAGES, VALIDATION_MESSAGES } from "@/constants/messages";
import { ModalCommon } from "@/components/common/ModalCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { SelectCommon, type SelectOption } from "@/components/common/SelectCommon";
import { CheckboxCommon } from "@/components/common/CheckboxCommon";
import { FormCommon } from "@/components/common/FormCommon";
import {
  AdminPlant,
  AdminPlantCareLevel,
  AdminPlantLightRequirement,
  AdminPlantServiceType,
  AdminCategory,
  CreateAdminPlantPayload,
  CreateAdminCategoryPayload,
} from "../types";
import {
  ADMIN_PLANT_SERVICE_TYPE_CONFIG,
  ADMIN_PLANT_SERVICE_TYPE_OPTIONS,
  ADMIN_PLANT_LIGHT_OPTIONS,
  ADMIN_PLANT_CARE_OPTIONS,
} from "../constants/plants";
import { useCreateAdminCategory } from "../hooks/useAdminCategories";
import { adminPlantsApi } from "../api/adminPlantsApi";
import { AdminCategoryFormModal } from "./AdminCategoryFormModal";
import {
  AdminPlantVariantsEditor,
  newVariantRow,
  validateVariantRows,
  variantRowsFromDetails,
  variantRowsToPayload,
  type VariantRow,
} from "./AdminPlantVariantsEditor";
import { mediaUrl } from "@/utils/mediaUrl";

interface AdminPlantFormModalProps {
  plant: AdminPlant | null; // null means create mode, object means edit mode
  categories: AdminCategory[];
  open: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateAdminPlantPayload) => void;
}

export const AdminPlantFormModal: React.FC<AdminPlantFormModalProps> = ({
  plant,
  categories,
  open,
  isLoading = false,
  onClose,
  onSubmit,
}) => {
  const isEditMode = Boolean(plant);
  const [isQuickCategoryModalOpen, setIsQuickCategoryModalOpen] = useState(false);
  const { mutate: quickCreateCategory, isPending: isQuickCreating } = useCreateAdminCategory();

  const [formData, setFormData] = useState<CreateAdminPlantPayload>({
    name: "",
    category: "",
    description: "",
    care_guide: "",
    care_level: "",
    light_requirement: "",
    service_type: "BOTH",
    is_active: true,
    primary_image: "",
  });

  const [variantRows, setVariantRows] = useState<VariantRow[]>(() => [newVariantRow("M")]);

  const [errors, setErrors] = useState<{
    name?: string;
    category?: string;
    variants?: string;
  }>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [useUrlMode, setUseUrlMode] = useState(false);

  useEffect(() => {
    if (plant) {
      setFormData({
        name: plant.name || "",
        category: plant.category || "",
        description: plant.description || "",
        care_guide: plant.care_guide || "",
        care_level: plant.care_level || "",
        light_requirement: plant.light_requirement || "",
        service_type: plant.service_type || "BOTH",
        is_active: plant.is_active,
        primary_image: plant.primary_image || "",
      });
      setVariantRows(variantRowsFromDetails(plant.details));
      setUseUrlMode(Boolean(plant.primary_image && !plant.primary_image.includes("/media/")));
    } else {
      setFormData({
        name: "",
        category: categories.length > 0 ? categories[0].id : "",
        description: "",
        care_guide: "",
        care_level: "",
        light_requirement: "",
        service_type: "BOTH",
        is_active: true,
        primary_image: "",
      });
      setVariantRows([newVariantRow("M")]);
      setUseUrlMode(false);
    }
    setErrors({});
    setUploadError(null);
  }, [plant, categories, open]);

  const handleUploadFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setUploadError(MESSAGES.IMAGE_TYPE_INVALID);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError(MESSAGES.IMAGE_SIZE_EXCEEDED);
      return;
    }

    setUploadError(null);
    setIsUploading(true);

    try {
      const res = await adminPlantsApi.uploadImage(file);
      const imageUrl = res.relative_url || res.url || "";
      setFormData((prev) => ({ ...prev, primary_image: imageUrl }));
    } catch (err: any) {
      const msg = err?.response?.data?.error || MESSAGES.IMAGE_UPLOAD_FAILED;
      setUploadError(msg);
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleUploadFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleUploadFile(file);
    }
  };

  const handleRemoveImage = () => {
    setFormData((prev) => ({ ...prev, primary_image: "" }));
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const categoryOptions: SelectOption[] = categories.map((cat) => ({
    value: cat.id,
    label: cat.name,
  }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: { name?: string; category?: string; variants?: string } = {};
    if (!formData.name.trim()) {
      newErrors.name = VALIDATION_MESSAGES.REQUIRED(LABELS.admin.PLANTS_FORM_NAME);
    }
    if (!formData.category) {
      newErrors.category = VALIDATION_MESSAGES.REQUIRED_FIELD;
    }
    const variantError = validateVariantRows(variantRows);
    if (variantError) {
      newErrors.variants = variantError;
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    const effectiveServiceType = formData.service_type || "BOTH";
    onSubmit({
      ...formData,
      name: formData.name.trim(),
      description: formData.description?.trim(),
      care_guide: formData.care_guide?.trim(),
      service_type: effectiveServiceType,
      primary_image: formData.primary_image?.trim() || undefined,
      variant_items: variantRowsToPayload(variantRows, effectiveServiceType),
    });
  };

  const handleQuickCategorySubmit = (catPayload: CreateAdminCategoryPayload) => {
    quickCreateCategory(catPayload, {
      onSuccess: (newCat) => {
        setIsQuickCategoryModalOpen(false);
        if (newCat?.id) {
          setFormData((prev) => ({ ...prev, category: newCat.id }));
          setErrors((prev) => ({ ...prev, category: undefined }));
        }
      },
    });
  };

  return (
    <>
      <ModalCommon
        open={open}
        onClose={onClose}
        title={
          isEditMode
            ? LABELS.admin.PLANTS_MODAL_EDIT_TITLE
            : LABELS.admin.PLANTS_MODAL_ADD_TITLE
        }
        className="max-w-2xl w-full"
      >
      <FormCommon
        onSubmit={handleSubmit}
        isSubmitting={isLoading}
        className="space-y-4 pt-2"
      >
        {/* Name & Category Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label
              htmlFor="plant-name-input"
              className="block text-xs font-semibold text-surface-700"
            >
              {LABELS.admin.PLANTS_FORM_NAME} <span className="text-rose-500">*</span>
            </label>
            <TextFieldCommon
              id="plant-name-input"
              value={formData.name}
              onChange={(e) => {
                setFormData((prev) => ({ ...prev, name: e.target.value }));
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder={LABELS.admin.PLANTS_FORM_NAME_PLACEHOLDER}
              disabled={isLoading}
              error={errors.name}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="plant-category-select"
                className="block text-xs font-semibold text-surface-700"
              >
                {LABELS.admin.PLANTS_FORM_CATEGORY} <span className="text-rose-500">*</span>
              </label>
              <ButtonCommon
                type="button"
                variant="unstyled"
                size="unstyled"
                onClick={() => setIsQuickCategoryModalOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:text-brand-dark hover:underline"
              >
                <Plus className="w-3 h-3" />
                {LABELS.admin.PLANTS_QUICK_ADD_CATEGORY}
              </ButtonCommon>
            </div>
            <SelectCommon
              id="plant-category-select"
              options={categoryOptions}
              value={formData.category}
              onChange={(e) => {
                setFormData((prev) => ({ ...prev, category: e.target.value }));
                if (errors.category)
                  setErrors((prev) => ({ ...prev, category: undefined }));
              }}
              disabled={isLoading}
            />
            {errors.category && (
              <p className="text-[11px] text-rose-500 mt-1">{errors.category}</p>
            )}
          </div>
        </div>

        {/* Service Type Row: Chỉ mua / Chỉ cho thuê / Mua & Cho thuê */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-surface-700">
            {LABELS.admin.PLANTS_FORM_SERVICE_TYPE}
          </label>
          <div className="grid grid-cols-3 gap-2">
            {ADMIN_PLANT_SERVICE_TYPE_OPTIONS.map((opt) => {
              const isSelected = (formData.service_type || "BOTH") === opt.value;
              return (
                <ButtonCommon
                  key={opt.value}
                  type="button"
                  variant="unstyled"
                  size="unstyled"
                  disabled={isLoading}
                  onClick={() => {
                    const nextType = opt.value as AdminPlantServiceType;
                    setFormData((prev) => ({ ...prev, service_type: nextType }));
                  }}
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-all text-center ${
                    isSelected
                      ? "bg-brand/10 border-brand text-brand shadow-2xs"
                      : "bg-white border-surface-200 text-surface-600 hover:bg-surface-50 hover:text-surface-900"
                  }`}
                >
                  {opt.label}
                </ButtonCommon>
              );
            })}
          </div>
          <p className="text-[11px] text-surface-500">
            {
              ADMIN_PLANT_SERVICE_TYPE_CONFIG[formData.service_type || "BOTH"]
                .hint
            }
          </p>
        </div>

        <AdminPlantVariantsEditor
          rows={variantRows}
          onChange={(rows) => {
            setVariantRows(rows);
            if (errors.variants) setErrors((prev) => ({ ...prev, variants: undefined }));
          }}
          serviceType={formData.service_type || "BOTH"}
          disabled={isLoading}
          error={errors.variants}
        />

        {/* Image Upload / URL Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-surface-700">
              {LABELS.admin.PLANTS_FORM_IMAGE_LABEL}
            </label>
            <ButtonCommon
              type="button"
              variant="unstyled"
              size="unstyled"
              onClick={() => {
                setUseUrlMode(!useUrlMode);
                setUploadError(null);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:text-brand-dark hover:underline"
            >
              {useUrlMode ? (
                <>
                  <UploadCloud className="w-3 h-3" />
                  {LABELS.admin.PLANTS_IMAGE_UPLOAD_BTN}
                </>
              ) : (
                <>
                  <Link2 className="w-3 h-3" />
                  {LABELS.admin.PLANTS_IMAGE_URL_BTN}
                </>
              )}
            </ButtonCommon>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
            disabled={isLoading || isUploading}
          />

          {useUrlMode ? (
            /* Mode 1: Dán link URL */
            <div className="space-y-2">
              <TextFieldCommon
                id="plant-image-input"
                value={formData.primary_image || ""}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, primary_image: e.target.value }));
                  setUploadError(null);
                }}
                placeholder={LABELS.admin.PLANTS_FORM_IMAGE_URL_PLACEHOLDER}
                disabled={isLoading}
              />
              {formData.primary_image ? (
                <div className="relative w-28 h-28 rounded-lg overflow-hidden border border-surface-200 bg-surface-50 group">
                  <img
                    src={mediaUrl(formData.primary_image)}
                    alt="Preview"
                    className="w-full h-full object-cover"
                    onError={() => setUploadError(MESSAGES.IMAGE_URL_INVALID)}
                  />
                  <ButtonCommon
                    type="button"
                    variant="unstyled"
                    size="unstyled"
                    onClick={handleRemoveImage}
                    className="absolute top-1 right-1 p-1 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors"
                    title={LABELS.admin.PLANTS_IMAGE_DELETE_BTN}
                  >
                    <X className="w-3.5 h-3.5" />
                  </ButtonCommon>
                </div>
              ) : null}
            </div>
          ) : (
            /* Mode 2: Tải file từ máy tính */
            <div>
              {formData.primary_image ? (
                /* Đã có ảnh preview */
                <div className="relative flex items-center gap-4 p-3 rounded-xl border border-emerald-200 bg-emerald-50/40">
                  <div className="relative w-20 h-20 rounded-lg overflow-hidden border border-surface-200 bg-surface-100 shrink-0 shadow-2xs">
                    <img
                      src={mediaUrl(formData.primary_image)}
                      alt="Plant Preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                      <span>{LABELS.admin.PLANTS_IMAGE_UPLOADED_SUCCESS}</span>
                    </div>
                    <p className="text-[11px] text-surface-500 truncate mt-0.5">
                      {formData.primary_image}
                    </p>
                    <div className="flex items-center gap-2 mt-2">
                      <ButtonCommon
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isLoading || isUploading}
                        className="text-xs h-7 px-2.5 rounded-md"
                      >
                        {LABELS.admin.PLANTS_IMAGE_CHANGE_BTN}
                      </ButtonCommon>
                      <ButtonCommon
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleRemoveImage}
                        disabled={isLoading || isUploading}
                        className="text-xs h-7 px-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-md"
                      >
                        {LABELS.admin.PLANTS_IMAGE_DELETE_BTN}
                      </ButtonCommon>
                    </div>
                  </div>
                </div>
              ) : (
                /* Khung Dropzone chọn file */
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => !isUploading && fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-all duration-200 flex flex-col items-center justify-center gap-2 ${
                    isDragging
                      ? "border-brand bg-brand/5 scale-[0.99]"
                      : "border-surface-300 hover:border-brand/70 hover:bg-surface-50/80 bg-white"
                  } ${isUploading ? "pointer-events-none opacity-80" : ""}`}
                >
                  {isUploading ? (
                    <div className="flex flex-col items-center gap-2 py-3">
                      <Loader2 className="w-7 h-7 text-brand animate-spin" />
                      <p className="text-xs font-medium text-surface-700">
                        {LABELS.admin.PLANTS_IMAGE_UPLOADING}
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="w-10 h-10 rounded-full bg-brand/10 text-brand flex items-center justify-center shadow-2xs">
                        <UploadCloud className="w-5 h-5" />
                      </div>
                      <div className="text-xs text-surface-600">
                        <span className="font-semibold text-brand hover:underline">
                          {LABELS.admin.PLANTS_IMAGE_DROPZONE_SELECT}
                        </span>{" "}
                        {LABELS.admin.PLANTS_IMAGE_DROPZONE_OR_DRAG}
                      </div>
                      <p className="text-[11px] text-surface-400">
                        {LABELS.admin.PLANTS_IMAGE_DROPZONE_HINT}
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {uploadError && (
            <p className="text-[11px] font-medium text-rose-600 mt-1 flex items-center gap-1">
              <span>•</span> {uploadError}
            </p>
          )}
        </div>

        {/* Description */}
        <TextareaCommon
          id="plant-desc-input"
          label={LABELS.admin.PLANTS_FORM_DESCRIPTION}
          rows={3}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={formData.description || ""}
          onChange={(e) =>
            setFormData((prev) => ({ ...prev, description: e.target.value }))
          }
          placeholder={LABELS.admin.PLANTS_FORM_DESCRIPTION_PLACEHOLDER}
          disabled={isLoading}
          className="w-full text-xs"
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <SelectCommon
            label={LABELS.admin.PLANTS_FORM_LIGHT_REQUIREMENT}
            options={ADMIN_PLANT_LIGHT_OPTIONS}
            value={formData.light_requirement || ""}
            onChange={(event) => setFormData((prev) => ({
              ...prev, light_requirement: event.target.value as AdminPlantLightRequirement,
            }))}
            disabled={isLoading}
          />
          <SelectCommon
            label={LABELS.admin.PLANTS_FORM_CARE_LEVEL}
            options={ADMIN_PLANT_CARE_OPTIONS}
            value={formData.care_level || ""}
            onChange={(event) => setFormData((prev) => ({
              ...prev, care_level: event.target.value as AdminPlantCareLevel,
            }))}
            disabled={isLoading}
          />
        </div>

        {/* Care Guide */}
        <TextareaCommon
          id="plant-care-input"
          label={LABELS.admin.PLANTS_FORM_CARE_GUIDE}
          rows={3}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={formData.care_guide || ""}
          onChange={(e) =>
            setFormData((prev) => ({ ...prev, care_guide: e.target.value }))
          }
          placeholder={LABELS.admin.PLANTS_FORM_CARE_GUIDE_PLACEHOLDER}
          disabled={isLoading}
          className="w-full text-xs"
        />

        {/* Active Checkbox */}
        <div className="pt-1">
          <CheckboxCommon
            id="plant-active-checkbox"
            checked={formData.is_active ?? true}
            onChange={(e) =>
              setFormData((prev) => ({ ...prev, is_active: e.target.checked }))
            }
            label={LABELS.admin.PLANTS_FORM_STATUS}
            disabled={isLoading}
          />
        </div>

        {/* Modal Action Buttons */}
        <div className="flex items-center justify-end gap-2 pt-4 border-t border-surface-200/80">
          <ButtonCommon
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isLoading}
          >
            {LABELS.admin.PLANTS_FORM_CANCEL}
          </ButtonCommon>

          <ButtonCommon
            type="submit"
            variant="brand"
            size="sm"
            isLoading={isLoading}
          >
            {LABELS.admin.PLANTS_FORM_SAVE}
          </ButtonCommon>
        </div>
      </FormCommon>
    </ModalCommon>

    <AdminCategoryFormModal
      open={isQuickCategoryModalOpen}
      category={null}
      isLoading={isQuickCreating}
      onClose={() => setIsQuickCategoryModalOpen(false)}
      onSubmit={handleQuickCategorySubmit}
    />
  </>
  );
};
