import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MESSAGES } from "@/constants/messages";
import { adminRentalsApi } from "../api/adminRentalsApi";
import type { AdminRentalQueryParams } from "../types";
import { CONTRACTABLE_ORDERS_KEY, CONTRACTS_KEY, RENTAL_ORDERS_KEY } from "./rentalQueryKeys";

// Trang tự hiển thị lỗi tải kèm nút thử lại.
const silent = { silentError: true };

export const useAdminRentals = (params: AdminRentalQueryParams) =>
  useQuery({
    queryKey: [...RENTAL_ORDERS_KEY, "list", params],
    queryFn: () => adminRentalsApi.list(params),
    // Chi tiết luôn tải mới, nên danh sách cũng không giữ số cũ kẻo hai chỗ lệch nhau.
    staleTime: 0,
    meta: silent,
  });

// Số cây còn lại thay đổi theo từng đơn được duyệt nên luôn tải mới.
export const useAdminRental = (id: string) =>
  useQuery({
    queryKey: [...RENTAL_ORDERS_KEY, "detail", id],
    queryFn: () => adminRentalsApi.get(id),
    gcTime: 0,
    meta: silent,
  });

function useRefreshRentals() {
  const queryClient = useQueryClient();
  return () => {
    for (const queryKey of [RENTAL_ORDERS_KEY, CONTRACTS_KEY, CONTRACTABLE_ORDERS_KEY]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
}

interface ReviewPayload {
  id: string;
  /** Chỉ gửi khi ghi chú vừa được sửa mà chưa lưu. */
  surveyNotes?: string;
}

const saveUnsavedNotes = async ({ id, surveyNotes }: ReviewPayload) => {
  if (surveyNotes !== undefined) await adminRentalsApi.saveSurvey(id, surveyNotes);
};

export const useSaveSurvey = () => {
  const refresh = useRefreshRentals();
  return useMutation({
    mutationFn: saveUnsavedNotes,
    meta: {
      successMessage: MESSAGES.RENTAL_SURVEY_SAVED,
      errorMessage: MESSAGES.RENTAL_SURVEY_SAVE_ERROR,
    },
    onSuccess: refresh,
  });
};

export const useApproveRental = () => {
  const refresh = useRefreshRentals();
  return useMutation({
    mutationFn: async (payload: ReviewPayload) => {
      await saveUnsavedNotes(payload);
      await adminRentalsApi.approve(payload.id);
    },
    meta: {
      successMessage: MESSAGES.RENTAL_APPROVED,
      errorMessage: MESSAGES.RENTAL_APPROVE_ERROR,
    },
    // Duyệt không được thường do đơn hoặc số cây vừa đổi, nên lỗi cũng tải lại.
    onSettled: refresh,
  });
};

export const useCompleteRefund = () => {
  const refresh = useRefreshRentals();
  return useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) => adminRentalsApi.completeRefund(id, notes),
    meta: { successMessage: MESSAGES.RENTAL_REFUND_COMPLETED },
    onSettled: refresh,
  });
};

export const useCancelRental = () => {
  const refresh = useRefreshRentals();
  return useMutation({
    mutationFn: async ({ reason, ...payload }: ReviewPayload & { reason: string }) => {
      await saveUnsavedNotes(payload);
      await adminRentalsApi.cancel(payload.id, reason);
    },
    meta: {
      successMessage: MESSAGES.RENTAL_ORDER_CANCELLED,
      errorMessage: MESSAGES.RENTAL_ORDER_CANCEL_ERROR,
    },
    onSettled: refresh,
  });
};
