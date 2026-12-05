import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { cartApi } from "../api/cartApi";
import { useCartStore } from "../cartStore";
import type { CartQuoteLine } from "../types";

export function canBuyCartLine(item: CartQuoteLine) {
  return item.unit_price !== null && item.quantity <= item.available_quantity;
}

export function useCartQuote(shippingDistrict?: string) {
  const items = useCartStore((state) => state.items);
  const query = useQuery({
    queryKey: ["cart-quote", items, shippingDistrict ?? ""],
    queryFn: ({ signal }) => cartApi.quote(items, shippingDistrict, signal),
    enabled: items.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 0,
    meta: { silentError: true },
  });
  return { ...query, items };
}
