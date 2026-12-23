import type { AccountTodo } from "../api/accountApi";

export const ACCOUNT_ROUTES = {
  OVERVIEW: "/account",
  RENTALS: "/account/rentals",
  ORDERS: "/account/orders",
  TRANSACTIONS: "/account/transactions",
  PROFILE: "/profile",
} as const;

export const rentalDetailPath = (orderId: string, tab?: string) =>
  `${ACCOUNT_ROUTES.RENTALS}/${orderId}${tab && tab !== "overview" ? `?tab=${tab}` : ""}`;

/** Nơi làm một việc: đơn mua mở trang Đơn mua cây, còn lại mở đúng tab của đơn thuê. */
export function todoLink(todo: AccountTodo): string {
  if (todo.kind === "CONFIRM_PURCHASE_DELIVERY" || !todo.order_id) return ACCOUNT_ROUTES.ORDERS;
  return rentalDetailPath(todo.order_id, todo.tab);
}
