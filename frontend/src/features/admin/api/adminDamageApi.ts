import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type { AssessDamagePayload, PlantDamageReport, ReplacementCandidate } from "../types/damage";

const URL = API_ENDPOINTS.RENTALS.DAMAGE_REPORTS;

export const adminDamageApi = {
  list: async (status: string) =>
    (await httpClient.get<{ data: PlantDamageReport[] }>(URL, { params: { status: status || undefined } })).data.data,
  candidates: async (id: string) =>
    (await httpClient.get<{ data: ReplacementCandidate[] }>(`${URL}${id}/candidates/`)).data.data,
  assess: async ({ id, ...payload }: AssessDamagePayload & { id: string }) =>
    (await httpClient.post<{ data: PlantDamageReport }>(`${URL}${id}/assess/`, payload)).data.data,
  resolveComplaint: async ({ id, waive, response }: { id: string; waive: boolean; response: string }) =>
    (await httpClient.post<{ data: PlantDamageReport }>(`${URL}${id}/complaint/resolve/`, { waive, response })).data
      .data,
};
