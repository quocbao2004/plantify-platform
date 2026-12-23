import { Navigate, useLocation } from "react-router-dom";
import { ACCOUNT_ROUTES } from "../utils/todoLink";

/**
 * Đường dẫn cũ vẫn còn trong thông báo đã gửi và trang trả về của VNPay:
 * `/orders?tab=RENTALS…` sang Cây đang thuê, `/orders…` sang Đơn mua cây, giữ nguyên tham số.
 */
export function LegacyOrdersRedirect() {
  const { search, state } = useLocation();
  const params = new URLSearchParams(search);
  const rentals = params.get("tab") === "RENTALS";
  params.delete("tab");
  const query = params.toString();
  const target = rentals ? ACCOUNT_ROUTES.RENTALS : ACCOUNT_ROUTES.ORDERS;
  return <Navigate to={`${target}${query ? `?${query}` : ""}`} state={state} replace />;
}

export function LegacyPaymentsRedirect() {
  const { search } = useLocation();
  return <Navigate to={`${ACCOUNT_ROUTES.TRANSACTIONS}${search}`} replace />;
}
