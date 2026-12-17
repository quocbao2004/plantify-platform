import React from "react";
import { MapPin, PencilLine } from "lucide-react";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { LABELS } from "@/constants/labels";
import { cn } from "@/utils/cn";

export type DeliveryAddressMode = "default" | "other";

export interface DeliveryAddressModeCommonProps {
  mode: DeliveryAddressMode;
  defaultAddressText: string;
  onChangeMode: (mode: DeliveryAddressMode) => void;
  label?: string;
}

export const DeliveryAddressModeCommon: React.FC<DeliveryAddressModeCommonProps> = ({
  mode,
  defaultAddressText,
  onChangeMode,
  label = LABELS.checkout.ADDRESS_MODE_LABEL,
}) => {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-surface-800">{label}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onChangeMode("default")}
          aria-pressed={mode === "default"}
          className={cn(
            "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
            mode === "default"
              ? "border-brand-600 bg-brand-50/70 ring-1 ring-brand-600"
              : "border-surface-200 bg-white hover:border-surface-300"
          )}
        >
          <MapPin
            className={cn(
              "mt-0.5 h-4 w-4 shrink-0",
              mode === "default" ? "text-brand-700" : "text-surface-400"
            )}
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-surface-900">
                {LABELS.checkout.ADDRESS_MODE_DEFAULT}
              </span>
              <BadgeCommon variant="success" size="sm">
                {LABELS.checkout.ADDRESS_MODE_DEFAULT_BADGE}
              </BadgeCommon>
            </div>
            <p className="text-xs leading-relaxed text-surface-600 break-words">
              {defaultAddressText}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeMode("other")}
          aria-pressed={mode === "other"}
          className={cn(
            "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
            mode === "other"
              ? "border-brand-600 bg-brand-50/70 ring-1 ring-brand-600"
              : "border-surface-200 bg-white hover:border-surface-300"
          )}
        >
          <PencilLine
            className={cn(
              "mt-0.5 h-4 w-4 shrink-0",
              mode === "other" ? "text-brand-700" : "text-surface-400"
            )}
          />
          <div className="min-w-0 flex-1 space-y-1">
            <span className="block text-sm font-semibold text-surface-900">
              {LABELS.checkout.ADDRESS_MODE_OTHER}
            </span>
            <p className="text-xs leading-relaxed text-surface-600">
              {LABELS.checkout.ADDRESS_MODE_OTHER_DESC}
            </p>
          </div>
        </button>
      </div>
    </div>
  );
};
