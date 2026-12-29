import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminStaffApi } from "../api/adminStaffApi";
import { UpdateAdminStaffPayload } from "../types";
import { MESSAGES } from "@/constants/messages";
import { notify } from "@/services/notifications";
import type { PlanJobPayload, ScheduleItem } from "@/features/staff/types/schedule";
import { ADMIN_MAINTENANCE_QUERY_KEY } from "./useAdminMaintenance";
import { ADMIN_ORDERS_QUERY_KEY } from "./useAdminOrders";
import { ADMIN_SHIPPING_QUERY_KEY } from "./useAdminShipping";
import { ADMIN_SHIPPERS_QUERY_KEY } from "./useAdminShipping";

export const ADMIN_STAFF_QUERY_KEY = ["admin-staff"] as const;

export const useAdminStaffList = (params?: {
  role?: string;
  is_available?: boolean;
  search?: string;
}) => {
  return useQuery({
    queryKey: [...ADMIN_STAFF_QUERY_KEY, params],
    queryFn: () => adminStaffApi.getStaffList(params),
  });
};

const WORK_SCHEDULE_QUERY_KEY = ["admin-work-schedule"] as const;

/** Việc được phân công ở nhiều trang khác nên mở lịch là luôn tải lại. */
export const useAdminWorkSchedule = (day: string | null) => {
  return useQuery({
    queryKey: [...WORK_SCHEDULE_QUERY_KEY, day],
    queryFn: () => adminStaffApi.getWorkSchedule(day),
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
  });
};

/** Tải lại cả khi lỗi: thường là do nhân viên vừa bắt đầu việc đó. */
const useRefreshPlannedJobs = () => {
  const queryClient = useQueryClient();
  return () => {
    for (const queryKey of [
      WORK_SCHEDULE_QUERY_KEY,
      ADMIN_SHIPPING_QUERY_KEY,
      ADMIN_MAINTENANCE_QUERY_KEY,
      ADMIN_ORDERS_QUERY_KEY,
    ]) {
      queryClient.invalidateQueries({ queryKey });
    }
  };
};

export const usePlanJob = () => {
  const refresh = useRefreshPlannedJobs();
  return useMutation({
    mutationFn: ({ job, payload }: { job: ScheduleItem; payload: PlanJobPayload }) =>
      adminStaffApi.planJob(job, payload),
    meta: { successMessage: MESSAGES.JOB_PLANNED_SUCCESS },
    onSettled: refresh,
  });
};

export const useAutoAssignWeek = () => {
  const refresh = useRefreshPlannedJobs();
  return useMutation({
    mutationFn: adminStaffApi.autoAssignWeek,
    onSuccess: ({ assigned_count, processed_count }) => {
      if (assigned_count > 0) notify.success(MESSAGES.WEEK_AUTO_ASSIGN_SUCCESS(assigned_count, processed_count));
      else notify.info(MESSAGES.WEEK_AUTO_ASSIGN_NONE);
    },
    onSettled: refresh,
  });
};

export const useUpdateAdminStaff = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateAdminStaffPayload }) =>
      adminStaffApi.updateStaff(id, payload),
    meta: {
      successMessage: MESSAGES.STAFF_CONFIG_UPDATED,
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_STAFF_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_SHIPPERS_QUERY_KEY });
    },
  });
};
