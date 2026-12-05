import React, { useEffect, useRef, useState } from "react";
import { Calendar, ChevronDown, X } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { cn } from "@/utils/cn";
import { ButtonCommon } from "./ButtonCommon";
import { TextFieldCommon } from "./TextFieldCommon";

export interface DateRangeCommonProps {
  dateFrom: string;
  dateTo: string;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  onClear?: () => void;
  className?: string;
  ariaLabel?: string;
}

const toIsoDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatDisplayDate = (isoDate: string): string => {
  if (!isoDate) return "";
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
};

export const DateRangeCommon: React.FC<DateRangeCommonProps> = ({
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  onClear,
  className,
  ariaLabel = LABELS.common.DATE_RANGE_LABEL,
}) => {
  const [open, setOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(dateFrom);
  const [draftTo, setDraftTo] = useState(dateTo);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraftFrom(dateFrom);
    setDraftTo(dateTo);
  }, [dateFrom, dateTo]);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const hasValue = Boolean(dateFrom || dateTo);

  const displayLabel = (() => {
    if (dateFrom && dateTo) {
      return `${formatDisplayDate(dateFrom)} - ${formatDisplayDate(dateTo)}`;
    }
    if (dateFrom) {
      return `${LABELS.common.DATE_RANGE_FROM}: ${formatDisplayDate(dateFrom)}`;
    }
    if (dateTo) {
      return `${LABELS.common.DATE_RANGE_TO}: ${formatDisplayDate(dateTo)}`;
    }
    return LABELS.common.DATE_RANGE_ALL;
  })();

  const applyRange = (nextFrom: string, nextTo: string) => {
    onDateFromChange(nextFrom);
    onDateToChange(nextTo);
    setOpen(false);
  };

  const handleClear = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setDraftFrom("");
    setDraftTo("");
    if (onClear) {
      onClear();
    } else {
      onDateFromChange("");
      onDateToChange("");
    }
    setOpen(false);
  };

  const presets = [
    {
      key: "all",
      label: LABELS.common.DATE_RANGE_ALL,
      getRange: () => ({ from: "", to: "" }),
    },
    {
      key: "today",
      label: LABELS.common.DATE_RANGE_TODAY,
      getRange: () => {
        const today = toIsoDate(new Date());
        return { from: today, to: today };
      },
    },
    {
      key: "7d",
      label: LABELS.common.DATE_RANGE_LAST_7_DAYS,
      getRange: () => {
        const end = new Date();
        const start = new Date();
        start.setDate(end.getDate() - 6);
        return { from: toIsoDate(start), to: toIsoDate(end) };
      },
    },
    {
      key: "30d",
      label: LABELS.common.DATE_RANGE_LAST_30_DAYS,
      getRange: () => {
        const end = new Date();
        const start = new Date();
        start.setDate(end.getDate() - 29);
        return { from: toIsoDate(start), to: toIsoDate(end) };
      },
    },
    {
      key: "month",
      label: LABELS.common.DATE_RANGE_THIS_MONTH,
      getRange: () => {
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        return { from: toIsoDate(start), to: toIsoDate(now) };
      },
    },
  ] as const;

  return (
    <div ref={containerRef} className={cn("relative inline-block", className)}>
      <div
        role="group"
        aria-label={ariaLabel}
        className={cn(
          "inline-flex items-center h-9 rounded-lg border bg-white text-xs shadow-2xs transition-colors",
          hasValue
            ? "border-brand/40 bg-brand/5 text-brand-dark"
            : "border-surface-200 text-surface-700 hover:border-surface-300"
        )}
      >
        <ButtonCommon
          type="button"
          variant="unstyled"
          size="unstyled"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="inline-flex items-center gap-2 h-full px-3 text-xs font-medium whitespace-nowrap"
        >
          <Calendar className="w-3.5 h-3.5 text-surface-500 shrink-0" />
          <span>{displayLabel}</span>
          {!hasValue && (
            <ChevronDown className="w-3.5 h-3.5 text-surface-400 shrink-0" />
          )}
        </ButtonCommon>

        {hasValue && (
          <ButtonCommon
            type="button"
            variant="unstyled"
            size="unstyled"
            onClick={handleClear}
            title={LABELS.common.DATE_RANGE_CLEAR}
            aria-label={LABELS.common.DATE_RANGE_CLEAR}
            className="h-full px-2 border-l border-brand/20 text-surface-500 hover:text-surface-800 hover:bg-surface-100/70 rounded-r-lg transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </ButtonCommon>
        )}
      </div>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl border border-surface-200 bg-white shadow-lg z-30 p-3.5 space-y-3">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-surface-400">
              {LABELS.common.DATE_RANGE_PRESETS}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((preset) => {
                const { from, to } = preset.getRange();
                const isSelected = dateFrom === from && dateTo === to;
                return (
                  <ButtonCommon
                    key={preset.key}
                    type="button"
                    variant="unstyled"
                    size="unstyled"
                    onClick={() => applyRange(from, to)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors",
                      isSelected
                        ? "bg-brand text-white border-brand"
                        : "bg-surface-50 text-surface-700 border-surface-200 hover:bg-surface-100"
                    )}
                  >
                    {preset.label}
                  </ButtonCommon>
                );
              })}
            </div>
          </div>

          <div className="border-t border-surface-100 pt-3 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-surface-400">
              {LABELS.common.DATE_RANGE_CUSTOM}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <TextFieldCommon
                type="date"
                label={LABELS.common.DATE_RANGE_FROM}
                value={draftFrom}
                max={draftTo || undefined}
                onChange={(e) => setDraftFrom(e.target.value)}
                className="h-8 text-xs px-2"
              />
              <TextFieldCommon
                type="date"
                label={LABELS.common.DATE_RANGE_TO}
                value={draftTo}
                min={draftFrom || undefined}
                onChange={(e) => setDraftTo(e.target.value)}
                className="h-8 text-xs px-2"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-surface-100">
            <ButtonCommon
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => handleClear()}
            >
              {LABELS.common.RESET}
            </ButtonCommon>
            <ButtonCommon
              type="button"
              variant="primary"
              size="sm"
              className="h-7 px-3 text-xs"
              onClick={() => applyRange(draftFrom, draftTo)}
            >
              {LABELS.common.DATE_RANGE_APPLY}
            </ButtonCommon>
          </div>
        </div>
      )}
    </div>
  );
};
