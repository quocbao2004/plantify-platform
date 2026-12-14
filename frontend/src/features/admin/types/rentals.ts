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
}

export interface AdminRentalQueryParams {
  search?: string;
  status?: RentalOrderStatus;
  page?: number;
}
