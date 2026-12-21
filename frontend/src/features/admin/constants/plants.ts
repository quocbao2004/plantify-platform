import { LABELS } from "@/constants/labels";
import { BadgeVariant } from "@/components/common/BadgeCommon";

export const ADMIN_PLANT_LIGHT_OPTIONS = [
  { value: "", label: LABELS.admin.PLANTS_FORM_ATTRIBUTE_UNSET },
  { value: "LOW_LIGHT", label: LABELS.admin.PLANTS_LIGHT_LOW },
  { value: "MEDIUM_LIGHT", label: LABELS.admin.PLANTS_LIGHT_MEDIUM },
  { value: "BRIGHT_DIRECT", label: LABELS.admin.PLANTS_LIGHT_DIRECT },
] as const;

export const ADMIN_PLANT_CARE_OPTIONS = [
  { value: "", label: LABELS.admin.PLANTS_FORM_ATTRIBUTE_UNSET },
  { value: "EASY", label: LABELS.admin.PLANTS_CARE_EASY },
  { value: "MODERATE", label: LABELS.admin.PLANTS_CARE_MODERATE },
  { value: "DIFFICULT", label: LABELS.admin.PLANTS_CARE_DIFFICULT },
] as const;

export interface PlantStatusConfig {
  label: string;
  variant: BadgeVariant;
  dotColor: string;
}

export const ADMIN_PLANT_STATUS_CONFIG: Record<string, PlantStatusConfig> = {
  ACTIVE: {
    label: LABELS.admin.PLANTS_STATUS_ACTIVE,
    variant: "success",
    dotColor: "bg-emerald-500",
  },
  INACTIVE: {
    label: LABELS.admin.PLANTS_STATUS_INACTIVE,
    variant: "neutral",
    dotColor: "bg-surface-400",
  },
};

export const ADMIN_PLANT_STATUS_FILTER_OPTIONS = [
  { value: "ALL", label: LABELS.admin.PLANTS_FILTER_ALL_STATUS },
  { value: "ACTIVE", label: LABELS.admin.PLANTS_STATUS_ACTIVE },
  { value: "INACTIVE", label: LABELS.admin.PLANTS_STATUS_INACTIVE },
] as const;

export const ADMIN_PLANT_TABS = [
  { key: "ALL", label: LABELS.admin.PLANTS_TAB_ALL },
  { key: "ACTIVE", label: LABELS.admin.PLANTS_TAB_ACTIVE },
  { key: "INACTIVE", label: LABELS.admin.PLANTS_TAB_INACTIVE },
] as const;

export const ADMIN_PLANT_SERVICE_TYPE_CONFIG: Record<
  "BUY_ONLY" | "RENT_ONLY" | "BOTH",
  { label: string; variant: BadgeVariant; hint: string }
> = {
  BUY_ONLY: {
    label: LABELS.admin.PLANTS_SERVICE_BUY_ONLY,
    variant: "info",
    hint: LABELS.admin.PLANTS_FORM_SERVICE_BUY_HINT,
  },
  RENT_ONLY: {
    label: LABELS.admin.PLANTS_SERVICE_RENT_ONLY,
    variant: "warning",
    hint: LABELS.admin.PLANTS_FORM_SERVICE_RENT_HINT,
  },
  BOTH: {
    label: LABELS.admin.PLANTS_SERVICE_BOTH,
    variant: "success",
    hint: LABELS.admin.PLANTS_FORM_SERVICE_BOTH_HINT,
  },
};

export const ADMIN_PLANT_SERVICE_TYPE_OPTIONS = [
  { value: "BUY_ONLY", label: LABELS.admin.PLANTS_SERVICE_BUY_ONLY },
  { value: "RENT_ONLY", label: LABELS.admin.PLANTS_SERVICE_RENT_ONLY },
  { value: "BOTH", label: LABELS.admin.PLANTS_SERVICE_BOTH },
] as const;

export const ADMIN_PLANT_SERVICE_TYPE_FILTER_OPTIONS = [
  { value: "ALL", label: LABELS.admin.PLANTS_FILTER_ALL_SERVICE_TYPES },
  ...ADMIN_PLANT_SERVICE_TYPE_OPTIONS,
] as const;
