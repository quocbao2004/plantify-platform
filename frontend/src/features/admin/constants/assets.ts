import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { LABELS } from "@/constants/labels";
import type { AssetHealthCondition, AssetStatus } from "../types";

export const ASSET_STATUSES: AssetStatus[] = ["AVAILABLE", "RENTED", "MAINTENANCE", "RESERVED", "RETIRED", "SOLD"];
export const ASSET_HEALTHS: AssetHealthCondition[] = ["EXCELLENT", "FAIR", "NEEDS_CARE", "DAMAGED"];

export const ASSET_STATUS_CONFIG: Record<AssetStatus, { label: string; variant: BadgeVariant }> = {
  AVAILABLE: { label: LABELS.admin.ASSETS_STATUS_AVAILABLE, variant: "success" },
  RENTED: { label: LABELS.admin.ASSETS_STATUS_RENTED, variant: "info" },
  MAINTENANCE: { label: LABELS.admin.ASSETS_STATUS_MAINTENANCE, variant: "warning" },
  RESERVED: { label: LABELS.admin.ASSETS_STATUS_RESERVED, variant: "default" },
  RETIRED: { label: LABELS.admin.ASSETS_STATUS_RETIRED, variant: "error" },
  SOLD: { label: LABELS.admin.ASSETS_STATUS_SOLD, variant: "neutral" },
};

export const ASSET_HEALTH_LABELS: Record<AssetHealthCondition, string> = {
  EXCELLENT: LABELS.admin.ASSETS_HEALTH_EXCELLENT,
  FAIR: LABELS.admin.ASSETS_HEALTH_FAIR,
  NEEDS_CARE: LABELS.admin.ASSETS_HEALTH_NEEDS_CARE,
  DAMAGED: LABELS.admin.ASSETS_HEALTH_DAMAGED,
};

export const ASSET_HEALTH_TONE: Record<AssetHealthCondition, string> = {
  EXCELLENT: "text-emerald-700 bg-emerald-50",
  FAIR: "text-sky-700 bg-sky-50",
  NEEDS_CARE: "text-amber-700 bg-amber-50",
  DAMAGED: "text-rose-700 bg-rose-50",
};

export const ASSETS_PAGE_SIZE = 20;
/** Giới hạn số tem in một lần theo bộ lọc (tránh treo trình duyệt). */
export const ASSETS_PRINT_LIMIT = 300;
