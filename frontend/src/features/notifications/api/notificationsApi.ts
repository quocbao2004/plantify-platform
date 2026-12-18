import { API_ENDPOINTS } from "@/constants";
import { httpClient } from "@/services/api";

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string;
  read_at: string | null;
  created_at: string;
}

export interface NotificationFeed {
  unread_count: number;
  results: AppNotification[];
}

const URL = API_ENDPOINTS.NOTIFICATIONS;

export const notificationsApi = {
  list: async () => (await httpClient.get<NotificationFeed>(URL.LIST)).data,
  read: async (id: string) => {
    await httpClient.post(`${URL.LIST}${id}/read/`);
  },
  readAll: async () => {
    await httpClient.post(URL.READ_ALL);
  },
};
