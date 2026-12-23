import { httpClient } from "@/services/api";
import { API_ENDPOINTS } from "@/constants";

export interface DemoClock {
  enabled: boolean;
  now: string;
  today: string;
  offset_days: number;
  scheduler?: Record<string, number> | null;
  scheduler_error?: string;
}

export type AdvancePayload = { days: number } | { reset: true };

export const demoClockApi = {
  get: async (): Promise<DemoClock> => {
    const { data } = await httpClient.get<{ data: DemoClock }>(API_ENDPOINTS.DEMO_CLOCK);
    return data.data;
  },
  advance: async (payload: AdvancePayload): Promise<DemoClock> => {
    const { data } = await httpClient.post<{ data: DemoClock }>(API_ENDPOINTS.DEMO_CLOCK, payload);
    return data.data;
  },
};
