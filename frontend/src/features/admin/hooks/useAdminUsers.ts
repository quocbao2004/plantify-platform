import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminUsersApi } from "../api/adminUsersApi";
import {
  AdminUserQueryParams,
  CreateAdminUserPayload,
  UpdateAdminUserPayload,
} from "../types";
import { MESSAGES } from "@/constants/messages";
import { ADMIN_STAFF_QUERY_KEY } from "./useAdminStaff";
import { ADMIN_SHIPPERS_QUERY_KEY } from "./useAdminShipping";

export const ADMIN_USERS_QUERY_KEY = ["admin-users"] as const;

export const useAdminUsers = (params?: AdminUserQueryParams) => {
  return useQuery({
    queryKey: [...ADMIN_USERS_QUERY_KEY, params],
    queryFn: () => adminUsersApi.getUsers(params),
  });
};

export const useUpdateAdminUser = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateAdminUserPayload;
    }) => adminUsersApi.updateUser(id, payload),
    meta: {
      successMessage: MESSAGES.USER_STATUS_UPDATED,
      errorMessage: MESSAGES.USER_STATUS_UPDATE_ERROR,
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_USERS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_STAFF_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_SHIPPERS_QUERY_KEY });
    },
  });
};

export const useCreateAdminUser = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateAdminUserPayload) =>
      adminUsersApi.createUser(payload),
    meta: {
      successMessage: MESSAGES.USER_CREATED,
      errorMessage: MESSAGES.USER_CREATE_ERROR,
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_USERS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_STAFF_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_SHIPPERS_QUERY_KEY });
    },
  });
};
