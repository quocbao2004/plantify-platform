import type { AdminShipmentStatus, MaintenanceTaskStatus, MaintenanceTaskType } from "@/features/admin/types";

export type ShipmentType = "PURCHASE" | "DELIVERY" | "RETURN" | "REPLACEMENT";

interface ScheduleItemBase {
  id: string;
  code: string;
  /** Nhân viên phụ trách; null là chưa phân công. */
  staff: string | null;
  /** Ngày hẹn theo giờ Việt Nam, "YYYY-MM-DD". */
  date: string;
  /** "HH:MM"; null khi việc chỉ hẹn theo ngày. */
  time: string | null;
  reference: string;
  customer: string;
  phone: string;
  address: string;
  overdue: boolean;
  /** Còn đổi được người làm và giờ hẹn: việc chưa bắt đầu. */
  editable: boolean;
  /** Nhân viên phụ trách khu vực của địa chỉ này; chỉ có trong lịch của quản lý. */
  area_staff?: string[];
}

export type ScheduleItem =
  | (ScheduleItemBase & { kind: "SHIPMENT"; type: ShipmentType; status: AdminShipmentStatus })
  | (ScheduleItemBase & { kind: "CARE"; type: MaintenanceTaskType; status: MaintenanceTaskStatus });

export interface WeekSchedule {
  start: string;
  end: string;
  today: string;
  days: string[];
  items: ScheduleItem[];
}

export interface ScheduleStaff {
  id: string;
  staff_code: string;
  name: string;
  is_available: boolean;
  max_daily_tasks: number;
  service_areas: string[];
}

export interface TeamWeekSchedule extends WeekSchedule {
  staff: ScheduleStaff[];
}

/** Chỉ gửi những phần thay đổi. */
export interface PlanJobPayload {
  staff?: string;
  /** "YYYY-MM-DD" */
  date?: string;
  /** "HH:MM" */
  time?: string;
}
