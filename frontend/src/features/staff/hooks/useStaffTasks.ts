import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { staffTasksApi } from "../api/staffTasksApi";
import { CheckPlantPayload, CompleteCarePayload, RecallPayload, StaffReportPeriod, SubmitPODPayload } from "../types";
import { MESSAGES } from "@/constants/messages";

export const STAFF_TASKS_QUERY_KEY = ["staff-my-tasks"] as const;

export const useStaffMyTasks = (statusFilter: "OPEN" | "ALL" = "OPEN") => {
  return useQuery({
    queryKey: [...STAFF_TASKS_QUERY_KEY, statusFilter],
    queryFn: () => staffTasksApi.getMyTasks(statusFilter),
  });
};

export const useStaffMyReport = (period: StaffReportPeriod, enabled = true) => {
  return useQuery({
    queryKey: ["staff-my-report", period],
    queryFn: () => staffTasksApi.getMyReport(period),
    enabled,
  });
};

/** Cùng nhóm khóa với danh sách việc nên nhận đơn, giao xong... là lịch tự tải lại. */
export const useStaffMySchedule = (day: string | null) => {
  return useQuery({
    queryKey: [...STAFF_TASKS_QUERY_KEY, "schedule", day],
    queryFn: () => staffTasksApi.getMySchedule(day),
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
  });
};

export const useAcceptShipment = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (shipmentId: string) => staffTasksApi.acceptShipment(shipmentId),
    meta: { successMessage: MESSAGES.STAFF_SHIPMENT_ACCEPTED },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_TASKS_QUERY_KEY });
    },
  });
};

export const useStartDelivery = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, early }: { id: string; early?: boolean }) => staffTasksApi.startDelivery(id, early),
    meta: { successMessage: MESSAGES.STAFF_TASK_STARTED },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_TASKS_QUERY_KEY });
    },
  });
};

export const useSubmitShipmentPOD = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shipmentId, payload }: { shipmentId: string; payload: SubmitPODPayload }) =>
      staffTasksApi.submitPOD(shipmentId, payload),
    meta: { successMessage: MESSAGES.STAFF_TASK_COMPLETED },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_TASKS_QUERY_KEY });
    },
  });
};

export const useCreateHandover = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      shipmentId,
      ...payload
    }: {
      shipmentId: string;
      photo: string;
      notes: string;
    }) => staffTasksApi.createHandover(shipmentId, payload),
    meta: { silentError: true, successMessage: MESSAGES.STAFF_HANDOVER_SENT },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_TASKS_QUERY_KEY });
    },
  });
};

export const useRecall = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shipmentId, ...payload }: RecallPayload & { shipmentId: string }) =>
      staffTasksApi.recall(shipmentId, payload),
    meta: { silentError: true, successMessage: MESSAGES.STAFF_RECALL_SENT },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_TASKS_QUERY_KEY });
    },
  });
};

export type FailureReason = "CUSTOMER_ABSENT" | "UNREACHABLE" | "CUSTOMER_POSTPONED" | "WRONG_ADDRESS" | "OTHER";

export const FAILURE_REASONS: { value: FailureReason; label: string }[] = [
  { value: "CUSTOMER_ABSENT", label: "Khách vắng mặt" },
  { value: "UNREACHABLE", label: "Không liên lạc được khách" },
  { value: "CUSTOMER_POSTPONED", label: "Khách hẹn ngày khác" },
  { value: "WRONG_ADDRESS", label: "Sai hoặc không tìm thấy địa chỉ" },
  { value: "OTHER", label: "Lý do khác" },
];

export const useFailDelivery = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shipmentId, ...payload }: { shipmentId: string; reason: FailureReason; note: string; next_date?: string }) =>
      staffTasksApi.failDelivery(shipmentId, payload),
    meta: { silentError: true, successMessage: MESSAGES.STAFF_DELIVERY_FAILED },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_TASKS_QUERY_KEY });
    },
  });
};

export const useStartMaintenance = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) => staffTasksApi.startMaintenance(taskId),
    meta: { successMessage: MESSAGES.STAFF_TASK_STARTED },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_TASKS_QUERY_KEY });
    },
  });
};

export const useCheckPlant = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, payload }: { taskId: string; payload: CheckPlantPayload }) =>
      staffTasksApi.checkPlant(taskId, payload),
    meta: { silentError: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_TASKS_QUERY_KEY });
    },
  });
};

export const useCompleteMaintenance = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, payload }: { taskId: string; payload: CompleteCarePayload }) =>
      staffTasksApi.completeMaintenance(taskId, payload),
    meta: { successMessage: MESSAGES.STAFF_TASK_COMPLETED },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STAFF_TASKS_QUERY_KEY });
    },
  });
};
