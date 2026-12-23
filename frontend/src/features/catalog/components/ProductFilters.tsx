import React, { useEffect, useState } from "react";
import { Filter, RotateCcw } from "lucide-react";
import { ButtonCommon, SelectCommon, TextFieldCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import {
  ProductQueryParams,
  CareLevel,
  LightRequirement,
  Category,
} from "../types";
import {
  CARE_LEVEL_LABELS,
  LIGHT_REQUIREMENT_LABELS,
  PRICE_PRESETS,
  PRODUCT_SORT_OPTIONS,
} from "../constants";
import { cn } from "@/utils/cn";

interface ProductFiltersProps {
  filters: ProductQueryParams;
  categories?: Category[];
  onChange: (updated: Partial<ProductQueryParams>) => void;
  onReset: () => void;
}

export const ProductFilters: React.FC<ProductFiltersProps> = ({
  filters,
  categories,
  onChange,
  onReset,
}) => {
  const [minInput, setMinInput] = useState(
    filters.min_price !== undefined ? String(filters.min_price) : ""
  );
  const [maxInput, setMaxInput] = useState(
    filters.max_price !== undefined ? String(filters.max_price) : ""
  );

  useEffect(() => {
    setMinInput(filters.min_price !== undefined ? String(filters.min_price) : "");
    setMaxInput(filters.max_price !== undefined ? String(filters.max_price) : "");
  }, [filters.min_price, filters.max_price]);

  const applyPriceRange = () => {
    const parsedMin = minInput.trim() ? Number(minInput.trim()) : undefined;
    const parsedMax = maxInput.trim() ? Number(maxInput.trim()) : undefined;
    onChange({
      min_price:
        parsedMin !== undefined && Number.isFinite(parsedMin) && parsedMin >= 0
          ? parsedMin
          : undefined,
      max_price:
        parsedMax !== undefined && Number.isFinite(parsedMax) && parsedMax >= 0
          ? parsedMax
          : undefined,
      page: 1,
    });
  };

  const selectedCategoryValue =
    categories?.find(
      (category) =>
        category.slug === filters.category || category.name === filters.category
    )?.id ||
    filters.category ||
    "";

  return (
    <aside className="bg-white border border-surface-200 rounded-xl p-5 space-y-5">
      <div className="flex items-center justify-between pb-3 border-b border-surface-100">
        <div className="flex items-center gap-2 text-surface-900 font-semibold text-sm">
          <Filter className="w-4 h-4 text-brand shrink-0" />
          <span>{LABELS.catalog.FILTERS}</span>
        </div>
        <ButtonCommon
          variant="ghost"
          size="sm"
          onClick={onReset}
          className="text-surface-500 hover:text-surface-900 text-xs gap-1 px-2 h-7"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {LABELS.common.RESET}
        </ButtonCommon>
      </div>

      <div className="space-y-4">
        <SelectCommon
          label={LABELS.catalog.SORT_LABEL}
          value={filters.sort_by || ""}
          onChange={(event) =>
            onChange({
              sort_by:
                (event.target.value as ProductQueryParams["sort_by"]) ||
                undefined,
              page: 1,
            })
          }
          options={PRODUCT_SORT_OPTIONS.map((opt) => ({
            value: opt.value,
            label: opt.label,
          }))}
          className="text-xs"
        />

        <SelectCommon
          label={LABELS.catalog.CATEGORY}
          value={selectedCategoryValue}
          onChange={(event) =>
            onChange({ category: event.target.value || undefined, page: 1 })
          }
          options={[
            { value: "", label: LABELS.catalog.ALL_CATEGORIES },
            ...(categories || []).map((category) => ({
              value: category.id,
              label: category.name,
            })),
          ]}
          className="text-xs"
        />

        <SelectCommon
          label={LABELS.catalog.CARE_LEVEL}
          value={filters.care_level || ""}
          onChange={(event) =>
            onChange({
              care_level: (event.target.value as CareLevel) || undefined,
              page: 1,
            })
          }
          options={[
            { value: "", label: LABELS.catalog.ALL_CARE_LEVELS },
            ...Object.entries(CARE_LEVEL_LABELS).map(([value, label]) => ({
              value,
              label,
            })),
          ]}
          className="text-xs"
        />

        <SelectCommon
          label={LABELS.catalog.LIGHT_REQUIREMENT}
          value={filters.light_requirement || ""}
          onChange={(event) =>
            onChange({
              light_requirement:
                (event.target.value as LightRequirement) || undefined,
              page: 1,
            })
          }
          options={[
            { value: "", label: LABELS.catalog.ALL_LIGHT_REQUIREMENTS },
            ...Object.entries(LIGHT_REQUIREMENT_LABELS).map(
              ([value, label]) => ({
                value,
                label,
              })
            ),
          ]}
          className="text-xs"
        />

        {/* Khoảng giá */}
        <div className="pt-3 border-t border-surface-100 space-y-3">
          <p className="text-sm font-medium text-surface-700">
            {LABELS.catalog.PRICE_RANGE_LABEL}
          </p>

          <div className="flex flex-col gap-1.5">
            {PRICE_PRESETS.map((preset) => {
              const isSelected =
                filters.min_price === preset.min &&
                filters.max_price === preset.max;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onChange({
                      min_price: preset.min,
                      max_price: preset.max,
                      page: 1,
                    })
                  }
                  className={cn(
                    "w-full text-left px-3 py-2 rounded-lg text-xs font-medium border transition-colors",
                    isSelected
                      ? "bg-brand text-white border-brand"
                      : "bg-surface-50 text-surface-700 border-surface-200 hover:border-brand/40 hover:bg-brand-sage/40"
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2.5 items-end">
            <TextFieldCommon
              label={LABELS.catalog.PRICE_FROM_LABEL}
              type="number"
              min={0}
              step={10000}
              placeholder={LABELS.catalog.PRICE_FROM_PLACEHOLDER}
              value={minInput}
              onChange={(e) => setMinInput(e.target.value)}
              className="text-xs h-9"
            />
            <TextFieldCommon
              label={LABELS.catalog.PRICE_TO_LABEL}
              type="number"
              min={0}
              step={10000}
              placeholder={LABELS.catalog.PRICE_TO_PLACEHOLDER}
              value={maxInput}
              onChange={(e) => setMaxInput(e.target.value)}
              className="text-xs h-9"
            />
          </div>

          <ButtonCommon
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-center"
            onClick={applyPriceRange}
          >
            {LABELS.catalog.PRICE_APPLY}
          </ButtonCommon>
        </div>
      </div>
    </aside>
  );
};
