import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type {
  AdminContractTemplate,
  AdminRentalContract,
  AdminRentalOrder,
  ContractPreviewPayload,
  ContractPreviewResponse,
  CreateRentalContractPayload,
  UpdateContractTemplatePayload,
} from "../types";

const unwrapList = <T>(data: unknown): T[] => {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const record = data as { data?: unknown; results?: unknown };
    if (Array.isArray(record.data)) return record.data as T[];
    if (Array.isArray(record.results)) return record.results as T[];
  }
  return [];
};

export const adminContractsApi = {
  getTemplates: async (): Promise<AdminContractTemplate[]> => {
    const { data } = await httpClient.get(API_ENDPOINTS.ADMIN.CONTRACT_TEMPLATES);
    return unwrapList<AdminContractTemplate>(data);
  },

  updateTemplate: async (
    id: string,
    payload: UpdateContractTemplatePayload
  ): Promise<AdminContractTemplate> => {
    const { data } = await httpClient.patch<AdminContractTemplate>(
      `${API_ENDPOINTS.ADMIN.CONTRACT_TEMPLATES}${id}/`,
      payload
    );
    return data;
  },

  getContracts: async (): Promise<AdminRentalContract[]> => {
    const { data } = await httpClient.get(API_ENDPOINTS.ADMIN.CONTRACTS);
    return unwrapList<AdminRentalContract>(data);
  },

  createContract: async (
    payload: CreateRentalContractPayload
  ): Promise<AdminRentalContract> => {
    const { data } = await httpClient.post<AdminRentalContract>(
      API_ENDPOINTS.ADMIN.CONTRACTS,
      payload
    );
    return data;
  },

  updateContractStatus: async (
    id: string,
    status: string
  ): Promise<AdminRentalContract> => {
    const { data } = await httpClient.patch<AdminRentalContract>(
      `${API_ENDPOINTS.ADMIN.CONTRACTS}${id}/`,
      { status }
    );
    return data;
  },

  getRentalOrders: async (): Promise<AdminRentalOrder[]> => {
    const { data } = await httpClient.get(API_ENDPOINTS.ADMIN.RENTAL_ORDERS);
    return unwrapList<AdminRentalOrder>(data);
  },

  renderPreview: async (
    payload: ContractPreviewPayload
  ): Promise<ContractPreviewResponse> => {
    const { data } = await httpClient.post<ContractPreviewResponse>(
      API_ENDPOINTS.ADMIN.CONTRACT_PREVIEW,
      payload
    );
    return data;
  },
};
