import { httpClient } from "@/services/api";
import { API_ENDPOINTS } from "@/constants";
import type { ContractDocument } from "@/features/rentals/types";
import type {
  ContractableOrder,
  ContractFieldRegistry,
  ContractPreviewPayload,
  ContractStatusPayload,
  ContractTemplate,
  ContractTemplateKind,
  ContractTemplatePayload,
  ContractTemplateSummary,
  LessorProfile,
  LessorProfileState,
  RentalContract,
  RentalContractPayload,
  RentalContractQueryParams,
  RentalContractSummary,
} from "../types";

interface PaginatedEnvelope<T> {
  data: T[];
  pagination: { count: number };
}

const URLS = API_ENDPOINTS.RENTALS;
const MAX_PAGE_SIZE = 100;

async function getAllOnePage<T>(url: string, params: Record<string, string>): Promise<T[]> {
  const { data } = await httpClient.get<PaginatedEnvelope<T>>(url, {
    params: { ...params, page_size: MAX_PAGE_SIZE },
  });
  return data.data;
}

export const adminContractsApi = {
  getContracts: async (params: RentalContractQueryParams) => {
    const { data } = await httpClient.get<PaginatedEnvelope<RentalContractSummary>>(
      URLS.CONTRACTS,
      { params },
    );
    return { count: data.pagination.count, results: data.data };
  },
  getContract: async (id: string) =>
    (await httpClient.get<RentalContract>(`${URLS.CONTRACTS}${id}/`)).data,
  createContract: async (payload: RentalContractPayload) =>
    (await httpClient.post<RentalContract>(URLS.CONTRACTS, payload)).data,
  updateContract: async (id: string, payload: RentalContractPayload) =>
    (await httpClient.patch<RentalContract>(`${URLS.CONTRACTS}${id}/`, payload)).data,
  changeStatus: async (id: string, payload: ContractStatusPayload) =>
    (await httpClient.patch<RentalContract>(`${URLS.CONTRACTS}${id}/`, payload)).data,
  deleteContract: async (id: string): Promise<void> => {
    await httpClient.delete(`${URLS.CONTRACTS}${id}/`);
  },
  getDocument: async (id: string) =>
    (await httpClient.get<ContractDocument>(`${URLS.CONTRACTS}${id}/document/`)).data,
  preview: async (payload: ContractPreviewPayload) =>
    (await httpClient.post<ContractDocument>(URLS.CONTRACT_PREVIEW, payload)).data,
  getContractableOrders: () =>
    getAllOnePage<ContractableOrder>(URLS.ORDERS, { without_contract: "true" }),

  getFields: async () =>
    (await httpClient.get<ContractFieldRegistry>(URLS.CONTRACT_FIELDS)).data,
  getTemplates: (kind: ContractTemplateKind) =>
    getAllOnePage<ContractTemplateSummary>(URLS.CONTRACT_TEMPLATES, { kind }),
  getTemplate: async (id: string) =>
    (await httpClient.get<ContractTemplate>(`${URLS.CONTRACT_TEMPLATES}${id}/`)).data,
  saveTemplate: async (id: string | undefined, payload: ContractTemplatePayload) => {
    const { data } = id
      ? await httpClient.patch<ContractTemplate>(`${URLS.CONTRACT_TEMPLATES}${id}/`, payload)
      : await httpClient.post<ContractTemplate>(URLS.CONTRACT_TEMPLATES, payload);
    return data;
  },
  deleteTemplate: async (id: string): Promise<void> => {
    await httpClient.delete(`${URLS.CONTRACT_TEMPLATES}${id}/`);
  },

  getLessorProfile: async () =>
    (await httpClient.get<LessorProfileState>(URLS.LESSOR_PROFILE)).data,
  saveLessorProfile: async (payload: LessorProfile) =>
    (await httpClient.put<LessorProfileState>(URLS.LESSOR_PROFILE, payload)).data,
};
