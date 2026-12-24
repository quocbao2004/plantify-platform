import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminShippingApi } from "../api/adminShippingApi";
import { AdminShipmentQueryParams, UpdateAdminShipmentPayload } from "../types";
import { ADMIN_ORDERS_QUERY_KEY } from "./useAdminOrders";
import { MESSAGES } from "@/constants/messages";
import { notify } from "@/services/notifications";

export const ADMIN_SHIPPING_QUERY_KEY = ["admin-shipments"] as const;
export const ADMIN_SHIPPERS_QUERY_KEY = ["admin-shippers"] as const;

export const useAdminShipments = (params?: AdminShipmentQueryParams) => {
  return useQuery({
    queryKey: [...ADMIN_SHIPPING_QUERY_KEY, params],
    // Nhân viên đổi trạng thái từ máy khác, nên mở trang là tải mới.
    staleTime: 0,
    queryFn: () => adminShippingApi.getShipments(params),
  });
};

export const useAdminShipmentDetail = (id?: string) => {
  return useQuery({
    queryKey: [...ADMIN_SHIPPING_QUERY_KEY, "detail", id],
    queryFn: () => (id ? adminShippingApi.getShipmentDetail(id) : Promise.reject("No id")),
    enabled: Boolean(id),
  });
};

export const useAdminShippers = () => {
  return useQuery({
    queryKey: ADMIN_SHIPPERS_QUERY_KEY,
    queryFn: () => adminShippingApi.getShippers(),
  });
};

export const useUpdateAdminShipment = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateAdminShipmentPayload;
    }) => adminShippingApi.updateShipment(id, payload),
    meta: {
      successMessage: MESSAGES.SHIPMENT_ASSIGNED_SUCCESS,
      errorMessage: MESSAGES.SHIPMENT_ASSIGNED_ERROR,
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_SHIPPING_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_ORDERS_QUERY_KEY });
    },
  });
};

export const useAutoAssignAdminShipments = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload?: { shipment_ids?: string[]; force?: boolean }) =>
      adminShippingApi.autoAssignShipments(payload),
    onSuccess: (res) => {
      const assigned = res.assigned_count ?? 0;
      const total = res.processed_count ?? 0;
      if (assigned > 0) {
        notify.success(MESSAGES.SHIPMENT_AUTO_ASSIGN_SUCCESS(assigned, total));
      } else {
        notify.info(MESSAGES.SHIPMENT_AUTO_ASSIGN_NONE);
      }
      queryClient.invalidateQueries({ queryKey: ADMIN_SHIPPING_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ADMIN_ORDERS_QUERY_KEY });
    },
  });
};
