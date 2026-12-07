import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MESSAGES } from "@/constants/messages";
import { adminContractsApi } from "../api/adminContractsApi";
import type {
  CreateRentalContractPayload,
  UpdateContractTemplatePayload,
} from "../types";

export const ADMIN_CONTRACTS_QUERY_KEY = ["admin-contracts"] as const;
export const ADMIN_CONTRACT_TEMPLATES_QUERY_KEY = [
  "admin-contract-templates",
] as const;
export const ADMIN_RENTAL_ORDERS_QUERY_KEY = ["admin-rental-orders"] as const;

export const useAdminContractTemplates = () => {
  return useQuery({
    queryKey: ADMIN_CONTRACT_TEMPLATES_QUERY_KEY,
    queryFn: () => adminContractsApi.getTemplates(),
  });
};

export const useUpdateContractTemplate = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateContractTemplatePayload;
    }) => adminContractsApi.updateTemplate(id, payload),
    meta: {
      successMessage: MESSAGES.CONTRACT_TEMPLATE_SAVED,
      errorMessage: MESSAGES.CONTRACT_TEMPLATE_SAVE_ERROR,
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ADMIN_CONTRACT_TEMPLATES_QUERY_KEY,
      });
    },
  });
};

export const useAdminContracts = () => {
  return useQuery({
    queryKey: ADMIN_CONTRACTS_QUERY_KEY,
    queryFn: () => adminContractsApi.getContracts(),
  });
};

export const useAdminRentalOrders = () => {
  return useQuery({
    queryKey: ADMIN_RENTAL_ORDERS_QUERY_KEY,
    queryFn: () => adminContractsApi.getRentalOrders(),
  });
};

export const useCreateAdminContract = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateRentalContractPayload) =>
      adminContractsApi.createContract(payload),
    meta: {
      successMessage: MESSAGES.CONTRACT_CREATED,
      errorMessage: MESSAGES.CONTRACT_CREATE_ERROR,
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_CONTRACTS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_RENTAL_ORDERS_QUERY_KEY });
    },
  });
};

export const useUpdateAdminContractStatus = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      adminContractsApi.updateContractStatus(id, status),
    meta: {
      successMessage: MESSAGES.CONTRACT_UPDATED,
      errorMessage: MESSAGES.CONTRACT_UPDATE_ERROR,
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_CONTRACTS_QUERY_KEY });
    },
  });
};
