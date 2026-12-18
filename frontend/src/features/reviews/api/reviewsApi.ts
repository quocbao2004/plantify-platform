import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";
import type { AdminPlantReview, PlantReview, PlantReviewPage } from "../types";

const URL = API_ENDPOINTS.REVIEWS;

export const reviewsApi = {
  forPlant: async (plantId: string) => (await httpClient.get<PlantReviewPage>(`${URL.PLANT}${plantId}/`)).data,
  write: async ({ plantId, rating, comment }: { plantId: string; rating: number; comment: string }) =>
    (await httpClient.post<PlantReview>(`${URL.PLANT}${plantId}/`, { rating, comment })).data,
  adminList: async (params: { rating?: string; hidden?: boolean; search?: string }) =>
    (
      await httpClient.get<{ data: AdminPlantReview[] }>(URL.ADMIN, {
        params: { rating: params.rating || undefined, hidden: params.hidden || undefined, search: params.search || undefined },
      })
    ).data.data,
  setHidden: async ({ id, hidden }: { id: string; hidden: boolean }) =>
    (await httpClient.post<{ data: AdminPlantReview }>(`${URL.ADMIN}${id}/visibility/`, { hidden })).data.data,
};
