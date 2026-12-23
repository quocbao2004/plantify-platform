import React, { useEffect, useId, useRef, useState } from "react";
import { Check, MapPin, X } from "lucide-react";
import { cn } from "@/utils/cn";
import { ButtonCommon } from "./ButtonCommon";
import { TextFieldCommon } from "./TextFieldCommon";

/** Số gợi ý hiện thêm mỗi lần cuộn tới cuối danh sách. */
const OPTION_PAGE_SIZE = 20;
const LOAD_MORE_DISTANCE_PX = 48;

export interface AddressAutocompleteOption {
  id: string;
  label: string;
  meta?: string;
}

export interface AddressAutocompleteCommonProps {
  label: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  onSelectOption: (option: AddressAutocompleteOption) => void;
  options: readonly AddressAutocompleteOption[];
  selectedId?: string;
  placeholder?: string;
  helperText?: string;
  error?: string;
  required?: boolean;
  maxLength?: number;
  noResultsText?: string;
  clearLabel?: string;
  disabled?: boolean;
  onClear?: () => void;
}

export const AddressAutocompleteCommon: React.FC<
  AddressAutocompleteCommonProps
> = ({
  label,
  value,
  onChange,
  onSelectOption,
  options,
  selectedId,
  placeholder,
  helperText,
  error,
  required,
  maxLength,
  noResultsText,
  clearLabel,
  disabled,
  onClear,
}) => {
  const [open, setOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(OPTION_PAGE_SIZE);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  useEffect(() => {
    setVisibleCount(OPTION_PAGE_SIZE);
    if (listboxRef.current) listboxRef.current.scrollTop = 0;
  }, [value, open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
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
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const handleScroll = ({ currentTarget }: React.UIEvent<HTMLDivElement>) => {
    const { scrollHeight, scrollTop, clientHeight } = currentTarget;
    if (
      visibleCount < options.length &&
      scrollHeight - scrollTop - clientHeight < LOAD_MORE_DISTANCE_PX
    ) {
      setVisibleCount((count) => count + OPTION_PAGE_SIZE);
    }
  };

  const handleSelect = (option: AddressAutocompleteOption) => {
    onSelectOption(option);
    setOpen(false);
  };

  const handleClear = () => {
    onChange("");
    onClear?.();
    setOpen(true);
  };

  return (
    <div ref={containerRef} className="relative">
      <TextFieldCommon
        label={label}
        value={value}
        placeholder={placeholder}
        helperText={helperText}
        error={error}
        required={required}
        maxLength={maxLength}
        disabled={disabled}
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-autocomplete="list"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        rightElement={
          !disabled ? (
            <ButtonCommon
              type="button"
              variant="unstyled"
              size="unstyled"
              onClick={handleClear}
              aria-label={clearLabel}
              title={clearLabel}
              tabIndex={value ? 0 : -1}
              aria-hidden={!value}
              className={cn(
                "p-1 text-surface-400 hover:text-surface-700 transition-opacity",
                value ? "opacity-100" : "opacity-0 pointer-events-none"
              )}
            >
              <X className="w-3.5 h-3.5" />
            </ButtonCommon>
          ) : undefined
        }
      />

      {open && !disabled && (
        <div
          ref={listboxRef}
          id={listboxId}
          onScroll={handleScroll}
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border border-surface-200 bg-white shadow-lg py-1"
        >
          {options.length > 0 ? (
            options.slice(0, visibleCount).map((option) => {
              const isSelected = selectedId === option.id;
              return (
                <ButtonCommon
                  key={option.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  variant="unstyled"
                  size="unstyled"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelect(option)}
                  className={cn(
                    "w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors",
                    isSelected
                      ? "bg-brand/10 text-brand-dark font-semibold"
                      : "text-surface-800 hover:bg-surface-50"
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                    <span className="truncate">{option.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {option.meta && (
                      <span className="text-[11px] text-surface-500 font-medium">
                        {option.meta}
                      </span>
                    )}
                    {isSelected && <Check className="w-3.5 h-3.5 text-brand" />}
                  </span>
                </ButtonCommon>
              );
            })
          ) : (
            <p className="px-3.5 py-3 text-xs text-surface-500">
              {noResultsText}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
