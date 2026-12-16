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
  SCHEDULED: { label: "Đã lên lịch", variant: "info", dotColor: "bg-sky-500" },
  IN_PROGRESS: { label: "Đang thực hiện", variant: "warning", dotColor: "bg-amber-500" },
  COMPLETED: { label: "Đã hoàn thành", variant: "success", dotColor: "bg-emerald-500" },
  CANCELLED: { label: "Đã hủy", variant: "error", dotColor: "bg-rose-500" },
};

export const MAINTENANCE_HEALTH_CONFIG: Record<
  MaintenanceHealthStatus,
  { label: string; variant: BadgeVariant }
> = {
  GOOD: { label: "Cây khỏe mạnh", variant: "success" },
  NEEDS_CARE: { label: "Cần chăm thêm", variant: "warning" },
  DAMAGED: { label: "Hư hại / Cần đổi", variant: "error" },
};

export const MAINTENANCE_TYPE_LABELS: Record<MaintenanceTaskType, string> = {
  PERIODIC_CARE: "Chăm sóc định kỳ",
  ISSUE_CHECK: "Kiểm tra sự cố (48h)",
  FOLLOW_UP_CARE: "Chăm sóc bổ sung",
};

export const MAINTENANCE_TABS = [
  { key: "ALL", label: "Tất cả" },
  { key: "UNASSIGNED", label: "Chưa phân công" },
  { key: "SCHEDULED", label: "Đã lên lịch" },
  { key: "IN_PROGRESS", label: "Đang thực hiện" },
  { key: "COMPLETED", label: "Đã hoàn thành" },
] as const;
