import { httpClient } from "@/services/api";
import { API_ENDPOINTS } from "@/constants";
import type { CartItem, CartQuote } from "../types";

export const cartApi = {
  quote: async (
    items: CartItem[],
    shippingDistrict?: string,
    signal?: AbortSignal
  ): Promise<CartQuote> => {
    const payload = shippingDistrict
      ? { items, shipping_district: shippingDistrict }
      : { items };
    const { data } = await httpClient.post<CartQuote>(
      API_ENDPOINTS.ORDERS.CART_QUOTE,
      payload,
      { signal }
    );
    return data;
  },
};
