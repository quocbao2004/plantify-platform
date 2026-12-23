import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/authStore";
import { accountApi } from "../api/accountApi";

/** Mọi thao tác của khách trên đơn thuê đều làm mới ["user-rentals"]; tổng quan đi theo cùng khóa gốc. */
export const ACCOUNT_OVERVIEW_KEY = ["user-rentals", "overview"] as const;

export const useAccountOverview = () => {
  const userId = useAuthStore((auth) => auth.user?.id);
  return useQuery({
    queryKey: [...ACCOUNT_OVERVIEW_KEY, userId],
    queryFn: accountApi.overview,
    staleTime: 30_000,
    meta: { silentError: true },
  });
};

export const useMyRental = (id: string) =>
  useQuery({
    queryKey: ["user-rentals", "detail", id],
    queryFn: () => accountApi.rental(id),
    meta: { silentError: true },
  });
