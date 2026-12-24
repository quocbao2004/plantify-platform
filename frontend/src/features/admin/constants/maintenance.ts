import S from "@/constants/statusLabels.json";
import { BadgeVariant } from "@/components/common/BadgeCommon";
import {
  MaintenanceHealthStatus,
  MaintenanceTaskStatus,
  MaintenanceTaskType,
} from "../types";

export const MAINTENANCE_STATUS_CONFIG: Record<
  MaintenanceTaskStatus,
  { label: string; variant: BadgeVariant; dotColor: string }
> = {
  SCHEDULED: { label: S.care.SCHEDULED, variant: "info", dotColor: "bg-sky-500" },
  IN_PROGRESS: { label: S.care.IN_PROGRESS, variant: "warning", dotColor: "bg-amber-500" },
  COMPLETED: { label: S.care.COMPLETED, variant: "success", dotColor: "bg-emerald-500" },
  CANCELLED: { label: S.care.CANCELLED, variant: "error", dotColor: "bg-rose-500" },
};

export const MAINTENANCE_HEALTH_CONFIG: Record<
  MaintenanceHealthStatus,
  { label: string; variant: BadgeVariant }
> = {
  GOOD: { label: S.careHealth.GOOD, variant: "success" },
  NEEDS_CARE: { label: S.careHealth.NEEDS_CARE, variant: "warning" },
  DAMAGED: { label: S.careHealth.DAMAGED, variant: "error" },
};

export const MAINTENANCE_TYPE_LABELS: Record<MaintenanceTaskType, string> = {
  PERIODIC_CARE: "Chăm sóc định kỳ",
  ISSUE_CHECK: "Kiểm tra sự cố (48h)",
  FOLLOW_UP_CARE: "Chăm sóc bổ sung",
};

export const MAINTENANCE_TABS = [
  { key: "ALL", label: "Tất cả" },
  { key: "UNASSIGNED", label: "Chưa phân công" },
  { key: "SCHEDULED", label: S.care.SCHEDULED },
  { key: "IN_PROGRESS", label: S.care.IN_PROGRESS },
  { key: "COMPLETED", label: S.care.COMPLETED },
] as const;
