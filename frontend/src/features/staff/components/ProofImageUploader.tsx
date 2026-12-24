import React, { useRef, useState } from "react";
import { Loader2, Trash2, UploadCloud } from "lucide-react";
import { MESSAGES } from "@/constants/messages";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { staffTasksApi } from "../api/staffTasksApi";
import { mediaUrl } from "@/utils/mediaUrl";

interface ProofImageUploaderProps {
  id: string;
  label: string;
  value: string;
  onChange: (url: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
  disabled?: boolean;
}

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export const ProofImageUploader: React.FC<ProofImageUploaderProps> = ({
  id,
  label,
  value,
  onChange,
  onUploadingChange,
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const setUploadingState = (next: boolean) => {
    setIsUploading(next);
    onUploadingChange?.(next);
  };

  const handleFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setUploadError(MESSAGES.IMAGE_TYPE_INVALID);
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setUploadError(MESSAGES.IMAGE_SIZE_EXCEEDED);
      return;
    }

    setUploadError(null);
    setUploadingState(true);
    try {
      const res = await staffTasksApi.uploadImage(file);
      const imageUrl = res.relative_url || res.url || "";
      if (!imageUrl) {
        setUploadError(MESSAGES.IMAGE_UPLOAD_FAILED);
        return;
      }
      onChange(imageUrl);
    } catch {
      setUploadError(MESSAGES.IMAGE_UPLOAD_FAILED);
    } finally {
      setUploadingState(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled || isUploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-xs font-medium text-surface-700">
        {label}
      </label>

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleInputChange}
        disabled={disabled || isUploading}
        className="hidden"
      />

      {value ? (
        <div className="relative rounded-lg border border-surface-200 overflow-hidden bg-surface-50">
          <img
            src={mediaUrl(value)}
            alt={label}
            className="w-full h-44 object-cover"
          />
          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-white border-t border-surface-200">
            <ButtonCommon
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || isUploading}
              onClick={() => inputRef.current?.click()}
              className="text-xs h-7 px-2.5"
            >
              Đổi ảnh khác
            </ButtonCommon>
            <ButtonCommon
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || isUploading}
              onClick={() => {
                onChange("");
                setUploadError(null);
              }}
              className="text-xs h-7 px-2 text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa ảnh</span>
            </ButtonCommon>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled || isUploading}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`w-full rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors ${
            isDragging
              ? "border-brand bg-brand/5"
              : "border-surface-300 bg-surface-50/60 hover:border-brand/60 hover:bg-surface-50"
          } disabled:opacity-60 disabled:cursor-not-allowed`}
        >
          <div className="flex flex-col items-center gap-2 text-xs text-surface-600">
            {isUploading ? (
              <>
                <Loader2 className="w-6 h-6 text-brand animate-spin" />
                <span className="font-medium text-surface-700">Đang tải ảnh lên...</span>
              </>
            ) : (
              <>
                <UploadCloud className="w-6 h-6 text-brand" />
                <span className="font-medium text-surface-800">
                  Chọn hoặc chụp ảnh từ thiết bị
                </span>
                <span className="text-[11px] text-surface-400">
                  Hỗ trợ JPG, PNG, WEBP (tối đa 10MB)
                </span>
              </>
            )}
          </div>
        </button>
      )}

      {uploadError && (
        <p className="text-xs text-rose-600" role="alert">
          {uploadError}
        </p>
      )}
    </div>
  );
};
