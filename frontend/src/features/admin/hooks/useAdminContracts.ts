import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MESSAGES } from "@/constants/messages";
import { adminContractsApi } from "../api/adminContractsApi";
import type {
  ContractPreviewPayload,
  ContractStatusPayload,
  ContractTemplateKind,
  ContractTemplatePayload,
  LessorProfile,
  RentalContractPayload,
  RentalContractQueryParams,
} from "../types";
import { ADMIN_MAINTENANCE_QUERY_KEY } from "./useAdminMaintenance";
import { CONTRACTABLE_ORDERS_KEY, CONTRACTS_KEY, RENTAL_ORDERS_KEY } from "./rentalQueryKeys";

const TEMPLATES_KEY = ["admin-contract-templates"] as const;
const LESSOR_KEY = ["admin-lessor-profile"] as const;
// Trang tự hiển thị lỗi tải kèm nút thử lại.
const silent = { silentError: true };

export const useAdminContracts = (params: RentalContractQueryParams) =>
  useQuery({
    queryKey: [...CONTRACTS_KEY, "list", params],
    queryFn: () => adminContractsApi.getContracts(params),
    meta: silent,
  });

// Biểu mẫu lấy dữ liệu ban đầu từ đây nên không dùng lại bản cũ trong bộ nhớ đệm.
export const useAdminContract = (id?: string) =>
  useQuery({
    queryKey: [...CONTRACTS_KEY, "detail", id],
    queryFn: () => adminContractsApi.getContract(id ?? ""),
    enabled: Boolean(id),
    gcTime: 0,
    meta: silent,
  });

export const useContractDocument = (id?: string) =>
  useQuery({
    queryKey: [...CONTRACTS_KEY, "document", id],
    queryFn: () => adminContractsApi.getDocument(id ?? ""),
    enabled: Boolean(id),
    gcTime: 0,
    meta: silent,
  });

export const useContractableOrders = (enabled: boolean) =>
  useQuery({
    queryKey: CONTRACTABLE_ORDERS_KEY,
    queryFn: adminContractsApi.getContractableOrders,
    enabled,
    staleTime: 0,
  });

export const useContractFieldRegistry = () =>
  useQuery({
    queryKey: ["admin-contract-fields"],
    queryFn: adminContractsApi.getFields,
    staleTime: Infinity,
    meta: silent,
  });

export const useContractTemplates = (kind: ContractTemplateKind) =>
  useQuery({
    queryKey: [...TEMPLATES_KEY, "list", kind],
    queryFn: () => adminContractsApi.getTemplates(kind),
    meta: silent,
  });

export const contractTemplateQuery = (id?: string) =>
  queryOptions({
    queryKey: [...TEMPLATES_KEY, "detail", id],
    queryFn: () => adminContractsApi.getTemplate(id ?? ""),
    enabled: Boolean(id),
    gcTime: 0,
    meta: silent,
  });

export const useLessorProfile = (enabled: boolean) =>
  useQuery({ queryKey: LESSOR_KEY, queryFn: adminContractsApi.getLessorProfile, enabled });

function useInvalidateContracts() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [
        CONTRACTS_KEY,
        CONTRACTABLE_ORDERS_KEY,
        RENTAL_ORDERS_KEY,
        ADMIN_MAINTENANCE_QUERY_KEY,
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}

export const useSaveContract = (id?: string) => {
  const invalidate = useInvalidateContracts();
  return useMutation({
    mutationFn: (payload: RentalContractPayload) =>
      id ? adminContractsApi.updateContract(id, payload) : adminContractsApi.createContract(payload),
    meta: {
      successMessage: id ? MESSAGES.CONTRACT_UPDATED : MESSAGES.CONTRACT_CREATED,
      errorMessage: MESSAGES.CONTRACT_SAVE_ERROR,
    },
    onSuccess: () => void invalidate(),
  });
};

export const useChangeContractStatus = () => {
  const invalidate = useInvalidateContracts();
  return useMutation({
    mutationFn: ({ id, ...payload }: ContractStatusPayload & { id: string }) =>
      adminContractsApi.changeStatus(id, payload),
    meta: {
      successMessage: MESSAGES.CONTRACT_STATUS_UPDATED,
      errorMessage: MESSAGES.CONTRACT_STATUS_ERROR,
    },
    onSuccess: () => void invalidate(),
  });
};

export const useDeleteContract = () => {
  const invalidate = useInvalidateContracts();
  return useMutation({
    mutationFn: adminContractsApi.deleteContract,
    meta: {
      successMessage: MESSAGES.CONTRACT_DELETED,
      errorMessage: MESSAGES.CONTRACT_DELETE_ERROR,
    },
    onSuccess: () => void invalidate(),
  });
};

export const usePreviewContract = () =>
  useMutation({
    mutationFn: (payload: ContractPreviewPayload) => adminContractsApi.preview(payload),
    meta: { errorMessage: MESSAGES.CONTRACT_PREVIEW_ERROR },
  });

export const useSaveContractTemplate = (id?: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ContractTemplatePayload) => adminContractsApi.saveTemplate(id, payload),
    meta: {
      successMessage: MESSAGES.CONTRACT_TEMPLATE_SAVED,
      errorMessage: MESSAGES.CONTRACT_TEMPLATE_SAVE_ERROR,
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: TEMPLATES_KEY }),
  });
};

export const useDeleteContractTemplate = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adminContractsApi.deleteTemplate,
    meta: {
      successMessage: MESSAGES.CONTRACT_TEMPLATE_DELETED,
      errorMessage: MESSAGES.CONTRACT_TEMPLATE_DELETE_ERROR,
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: TEMPLATES_KEY }),
  });
};

export const useSaveLessorProfile = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: LessorProfile) => adminContractsApi.saveLessorProfile(payload),
    meta: {
      successMessage: MESSAGES.LESSOR_PROFILE_SAVED,
      errorMessage: MESSAGES.LESSOR_PROFILE_SAVE_ERROR,
    },
    onSuccess: (profile) => queryClient.setQueryData(LESSOR_KEY, profile),
  });
};
