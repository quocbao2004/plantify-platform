import type { CustomerRentalOrder, RentalOrderStatus } from "@/features/rentals/types";
import type { LesseeInfo } from "./contracts";

export interface AdminRentalOrder extends CustomerRentalOrder {
  user_email: string;
  /** Trống với đơn không gửi từ trang đăng ký thuê. */
  lessee_info: Partial<LesseeInfo>;
  survey_notes: string;
  /** Đơn của công ty hoặc nhiều cây cần khảo sát tại chỗ trước khi duyệt. */
  needs_survey: boolean;
}

export interface AdminRentalOrderDetail extends AdminRentalOrder {
  /** Số cây còn cho thuê theo id dòng cây, chỉ có khi đơn đang chờ xác nhận. */
  available_quantities: Record<string, number>;
  /** Cây kho đã chọn cho đơn, sau khi khách thanh toán. */
  assigned_assets: { id: string; asset_code: string; detail: string }[];
}

export type DeliverySlot = "MORNING" | "AFTERNOON";

export interface AssetChoice {
  id: string;
  asset_code: string;
  health_condition: string;
  health_display: string;
  current_location: string;
  notes: string;
}

export interface AssetChoices {
  /** Ngày giao muộn nhất (yyyy-mm-dd); giao lại được phép sau ngày bắt đầu thuê. */
  latest_delivery_date: string;
  redelivery_fee: string;
  lines: {
    detail: string;
    plant_name: string;
    plant_size: string;
    quantity: number;
    picked: AssetChoice[];
    free: AssetChoice[];
  }[];
}

export interface AdminRentalQueryParams {
  search?: string;
  status?: RentalOrderStatus;
  page?: number;
}
