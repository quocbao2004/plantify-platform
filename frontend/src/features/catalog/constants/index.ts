import { LABELS } from "@/constants/labels";

export const LIGHT_REQUIREMENT_LABELS = {
  LOW: "Ít sáng / Trong bóng râm",
  MEDIUM: "Ánh sáng vừa phải",
  BRIGHT_INDIRECT: "Ánh sáng gián tiếp",
  DIRECT: "Nắng trực tiếp",
} as const;

export const CARE_LEVEL_LABELS = {
  EASY: "Dễ chăm sóc",
  MODERATE: "Trung bình",
  DIFFICULT: "Đòi hỏi kinh nghiệm",
} as const;

export const SIZE_LABELS = {
  SMALL: "Nhỏ (< 30cm)",
  MEDIUM: "Vừa (30 - 80cm)",
  LARGE: "Lớn (> 80cm)",
  EXTRA_LARGE: "Rất lớn (> 150cm)",
} as const;

export const CATALOG_PAGE_SIZE = 12;

export const PRICE_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  min?: number;
  max?: number;
}> = [
  { id: "all", label: LABELS.catalog.PRICE_PRESET_ALL },
  { id: "under-200", label: LABELS.catalog.PRICE_PRESET_UNDER_200, max: 200000 },
  {
    id: "200-500",
    label: LABELS.catalog.PRICE_PRESET_200_500,
    min: 200000,
    max: 500000,
  },
  { id: "above-500", label: LABELS.catalog.PRICE_PRESET_ABOVE_500, min: 500000 },
];

export const PRODUCT_SORT_OPTIONS = [
  { value: "", label: LABELS.catalog.SORT_NEWEST },
  { value: "price_asc", label: LABELS.catalog.SORT_PRICE_ASC },
  { value: "price_desc", label: LABELS.catalog.SORT_PRICE_DESC },
  { value: "popular", label: LABELS.catalog.SORT_POPULAR },
] as const;
