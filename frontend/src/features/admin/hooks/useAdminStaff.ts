import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminStaffApi } from "../api/adminStaffApi";
import { UpdateAdminStaffPayload } from "../types";
import { MESSAGES } from "@/constants/messages";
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
