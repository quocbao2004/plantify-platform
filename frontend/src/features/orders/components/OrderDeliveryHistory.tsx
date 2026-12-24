import { DeliveryHistory } from "@/components/common/DeliveryHistory";
import { LABELS } from "@/constants/labels";
import { USER_ORDER_PAYMENT_METHOD, USER_ORDER_STATUS_CONFIG } from "../constants/orders";
import type { Order } from "../types";

const T = LABELS.orders.DELIVERY_HINTS;

function nextHint(order: Order) {
  switch (order.status) {
    case "PENDING":
      return order.payment?.method === USER_ORDER_PAYMENT_METHOD.VNPAY ? T.UNPAID : T.PENDING;
    case "PAID":
    case "PROCESSING":
      return T.PREPARING;
    case "DELIVERING":
      return order.delivery_history?.some(
        (shipment) => shipment.ship_type === "PURCHASE" && shipment.status === "DELIVERED_PENDING_CONFIRM",
      )
        ? T.ARRIVED
        : "";
    default:
      return "";
  }
}

/** Lịch sử giao của đơn mua, có từ lúc đặt hàng dù chưa có vận đơn. */
export function OrderDeliveryHistory({ order }: { order: Order }) {
  return (
    <DeliveryHistory
      history={order.delivery_history}
      placed={{ at: order.created_at, statusLabel: USER_ORDER_STATUS_CONFIG[order.status].label, hint: nextHint(order) }}
    />
  );
}
