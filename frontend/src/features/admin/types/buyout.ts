export interface BuyoutItem {
  asset: string;
  asset_code: string;
  plant_name: string;
  size: string;
  sale_price: string;
  rent_paid: string;
  price: string;
}

/** Khách mua lại cây đang thuê (BR-22). */
export interface RentalBuyout {
  id: string;
  buyout_code: string;
  items: BuyoutItem[];
  amount: string;
  payment_choice: "VNPAY" | "DEPOSIT";
  payment_choice_display: string;
  status: "PENDING_PAYMENT" | "COMPLETED" | "CANCELLED";
  status_display: string;
  completed_at: string | null;
  created_at: string;
}

export interface BuyoutQuotePlant extends BuyoutItem {
  bought_out: boolean;
  /** Chưa mua và cây không thuộc loại chỉ cho thuê. */
  can_buy: boolean;
}

export interface ContractBuyouts {
  plants: BuyoutQuotePlant[];
  deposit_available: string;
  rent_paid: string;
  buyouts: RentalBuyout[];
}

/** Một lần mua lại trong danh sách của admin, kèm hợp đồng và khách. */
export interface AdminRentalBuyout extends RentalBuyout {
  contract_id: string;
  contract_code: string;
  order_code: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
}
