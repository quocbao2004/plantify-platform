import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type { RentalExtension } from "../types/extension";

const URL = API_ENDPOINTS.RENTALS.EXTENSIONS;

export const adminExtensionsApi = {
  list: async (status: string) =>
    (await httpClient.get<{ data: RentalExtension[] }>(URL, { params: { status: status || undefined } })).data.data,
  approve: async (id: string) =>
    (await httpClient.post<{ data: RentalExtension }>(`${URL}${id}/approve/`)).data.data,
  reject: async ({ id, reason }: { id: string; reason: string }) =>
    (await httpClient.post<{ data: RentalExtension }>(`${URL}${id}/reject/`, { reason })).data.data,
};
