import { BaseEntity } from "./api";

/** Nhân viên chỉ còn một loại: nhân viên giao hàng (giao, chăm sóc định kỳ, thu hồi cây). */
export type UserRole = "CUSTOMER" | "DELIVERY" | "ADMIN";

export interface User extends BaseEntity {
  email: string;
  full_name?: string;
  phone_number?: string;
  ward_address?: string;
  street_address?: string;
  id_card?: string;
  avatar_url?: string;
  role: UserRole;
  is_active: boolean;
  is_verified?: boolean;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}
