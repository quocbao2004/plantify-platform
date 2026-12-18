import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminMaintenanceApi } from "../api/adminMaintenanceApi";
import { AdminMaintenanceQueryParams, UpdateAdminMaintenancePayload } from "../types";
import { MESSAGES } from "@/constants/messages";
import { notify } from "@/services/notifications";
import { ADMIN_SHIPPING_QUERY_KEY } from "./useAdminShipping";

export const ADMIN_MAINTENANCE_QUERY_KEY = ["admin-maintenance-tasks"] as const;

export const useAdminMaintenanceTasks = (params?: AdminMaintenanceQueryParams) => {
  return useQuery({
    queryKey: [...ADMIN_MAINTENANCE_QUERY_KEY, params],
    queryFn: () => adminMaintenanceApi.getTasks(params),
  });
};

export const useUpdateAdminMaintenanceTask = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateAdminMaintenancePayload }) =>
      adminMaintenanceApi.updateTask(id, payload),
    meta: {
      successMessage: MESSAGES.MAINTENANCE_UPDATED_SUCCESS,
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_MAINTENANCE_QUERY_KEY });
    },
  });
};

export const useAutoAssignMaintenanceTasks = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload?: { task_ids?: string[]; horizon_days?: number; force?: boolean }) =>
      adminMaintenanceApi.autoAssignTasks(payload),
    onSuccess: (res) => {
      const assigned = res.maintenance_assigned ?? res.assigned_count ?? 0;
      const total = res.maintenance_processed ?? res.processed_count ?? 0;
      notify.success(MESSAGES.MAINTENANCE_AUTO_ASSIGN_SUCCESS(assigned, total));
      queryClient.invalidateQueries({ queryKey: ADMIN_MAINTENANCE_QUERY_KEY });
    },
  });
};

export const useRunRentalScheduler = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (horizonDays?: number) => adminMaintenanceApi.runScheduler(horizonDays),
    onSuccess: (res) => {
      const assignedTotal = (res.shipments_assigned ?? 0) + (res.maintenance_assigned ?? 0);
      notify.success(
        MESSAGES.SCHEDULER_RUN_SUCCESS(
          res.returns_created ?? 0,
          res.tasks_generated ?? 0,
          assignedTotal
        )
      );
      queryClient.invalidateQueries({ queryKey: ADMIN_MAINTENANCE_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_SHIPPING_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: SCHEDULER_RUNS_QUERY_KEY });
    },
  });
};

export const SCHEDULER_RUNS_QUERY_KEY = ["admin-scheduler-runs"];

export const useSchedulerRuns = () =>
  useQuery({ queryKey: SCHEDULER_RUNS_QUERY_KEY, queryFn: adminMaintenanceApi.schedulerRuns, meta: { silentError: true } });
