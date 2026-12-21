import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type { AdminRentalBuyout } from "../types/buyout";

interface BuyoutPage {
  data: AdminRentalBuyout[];
  pagination: { count: number; total_pages: number; current_page: number; next: string | null; previous: string | null };
}

export const adminBuyoutsApi = {
  list: async (params: { page: number; status?: string; search?: string }, signal?: AbortSignal) =>
    (await httpClient.get<BuyoutPage>(API_ENDPOINTS.RENTALS.BUYOUTS, { params, signal })).data,
};
