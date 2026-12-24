import type { RefundInfo } from "@/types/refund";
import { UserRole } from "@/types";

export interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: UserRole | string;
  is_active: boolean;
  date_joined: string;
  created_at: string;
  updated_at: string;
}

export interface AdminUserQueryParams {
  search?: string;
  role?: string;
  is_active?: boolean | string;
  page?: number;
  page_size?: number;
}

export interface UpdateAdminUserPayload {
  full_name?: string;
  phone?: string;
  is_active?: boolean;
  role?: string;
}

export interface CreateAdminUserPayload {
  email: string;
  full_name: string;
  phone?: string;
  password: string;
  role: string;
  is_active: boolean;
}

// ─── Admin Order Management Types ──────────────────────────────────────────

export type AdminOrderStatus =
  | "PENDING"
  | "PAID"
  | "PROCESSING"
  | "DELIVERING"
  | "COMPLETED"
  | "CANCELLED";

export interface AdminOrderDetailItem {
  id: string;
  purchase_order: string;
  plant_detail: string;
  plant_name?: string;
  plant_sku?: string;
  plant_size?: string;
  primary_image?: string | null;
  plant_detail_info?: unknown;
  quantity: number;
  unit_price: number | string;
  total_price: number | string;
  created_at?: string;
  updated_at?: string;
}

export interface AdminOrderPayment {
  method: string;
  status: string;
  can_resume?: boolean;
  expired?: boolean;
}

export interface AdminOrder {
  id: string;
  order_code: string;
  user: string;
  user_email: string;
  user_name?: string;
  user_phone?: string;
  total_amount: number | string;
  shipping_fee?: number | string;
  payment?: AdminOrderPayment | null;
  status: AdminOrderStatus;
  status_display?: string;
  shipping_address: string;
  recipient_name: string;
  recipient_phone: string;
  shipper_name?: string;
  shipper_phone?: string;
  notes?: string;
  /** Yêu cầu hủy đơn mới nhất của khách. */
  cancel_request?: { id: string; status: AdminReturnStatus } | null;
  items_count?: number;
  details?: AdminOrderDetailItem[];
  created_at: string;
  updated_at: string;
}

export interface AdminOrderQueryParams {
  search?: string;
  status?: string;
  date_from?: string;
  date_to?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}

export interface UpdateAdminOrderStatusPayload {
  status: AdminOrderStatus;
  notes?: string;
}

// ─── Admin Plant Management Types ──────────────────────────────────────────

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  image_url?: string;
  is_active: boolean;
  sort_order?: number;
  plants_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface CreateAdminCategoryPayload {
  name: string;
  description?: string;
  image_url?: string;
  is_active?: boolean;
  sort_order?: number;
}

export interface UpdateAdminCategoryPayload {
  name?: string;
  description?: string;
  image_url?: string;
  is_active?: boolean;
  sort_order?: number;
}

export interface AdminCategoryQueryParams {
  search?: string;
  is_active?: string;
}

export interface AdminPlantDetailItem {
  id: string;
  sku: string;
  size?: string;
  height?: number | string | null;
  sale_price?: number | string | null;
  rental_price?: number | string | null;
  stock_quantity: number;
  assets_count?: number;
  available_assets_count?: number;
  status: string;
  description?: string;
  media?: Array<{
    id: string;
    file_url: string;
    is_primary: boolean;
  }>;
}

export type AdminPlantServiceType = "BUY_ONLY" | "RENT_ONLY" | "BOTH";
export type AdminPlantCareLevel = "" | "EASY" | "MODERATE" | "DIFFICULT";
export type AdminPlantLightRequirement = "" | "LOW_LIGHT" | "MEDIUM_LIGHT" | "BRIGHT_DIRECT";

export interface AdminPlant {
  id: string;
  category: string;
  category_name?: string;
  name: string;
  slug: string;
  description?: string;
  care_guide?: string;
  care_level?: AdminPlantCareLevel;
  light_requirement?: AdminPlantLightRequirement;
  service_type?: AdminPlantServiceType;
  service_type_display?: string;
  can_buy?: boolean;
  can_rent?: boolean;
  is_active: boolean;
  details?: AdminPlantDetailItem[];
  primary_image?: string | null;
  images?: Array<{
    id: string;
    image: string;
    is_primary: boolean;
    sort_order: number;
  }>;
  sale_price?: number;
  rental_price?: number;
  primary_asset_code?: string | null;
  assets_count?: number;
  created_at: string;
  updated_at: string;
}

export interface AdminPlantQueryParams {
  search?: string;
  category?: string;
  is_active?: string;
  service_type?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}

/** Một size gửi lên khi lưu cây: có `id` là sửa, không có là thêm mới. */
export interface AdminPlantVariantInput {
  id?: string;
  size: string;
  height?: number | null;
  sale_price: number;
  rental_price: number;
  stock_quantity: number;
}

export interface CreateAdminPlantPayload {
  variant_items?: AdminPlantVariantInput[];
  name: string;
  category: string;
  description?: string;
  care_guide?: string;
  care_level?: AdminPlantCareLevel;
  light_requirement?: AdminPlantLightRequirement;
  service_type?: AdminPlantServiceType;
  is_active?: boolean;
  primary_image?: string;
  sale_price?: number;
  rental_price?: number;
  stock_quantity?: number;
}

export interface UpdateAdminPlantPayload {
  variant_items?: AdminPlantVariantInput[];
  name?: string;
  category?: string;
  description?: string;
  care_guide?: string;
  care_level?: AdminPlantCareLevel;
  light_requirement?: AdminPlantLightRequirement;
  service_type?: AdminPlantServiceType;
  is_active?: boolean;
  primary_image?: string;
  sale_price?: number;
  rental_price?: number;
  stock_quantity?: number;
}


// ─── Admin Return/Exchange Management Types ────────────────────────────────

export type AdminReturnStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "COMPLETED"
  | "CANCELLED";

export type AdminReturnType =
  | "EXCHANGE"
  | "REFUND"
  | "CARE_SUPPORT"
  | "CANCEL_ORDER";

export type AdminReturnReason =
  | "DAMAGED_TRANSIT"
  | "WRONG_ITEM"
  | "DISEASE_14D"
  | "CHANGED_MIND"
  | "ORDERED_WRONG"
  | "WAITED_TOO_LONG"
  | "NOT_AS_DESCRIBED"
  | "OTHER";

export interface AdminReturnRequest {
  id: string;
  return_code: string;
  order: string;
  order_code: string;
  order_detail?: string | null;
  plant_name?: string;
  plant_sku?: string;
  plant_size?: string;
  plant_image?: string | null;
  user: string;
  user_name?: string;
  user_email?: string;
  user_phone?: string;
  request_type: AdminReturnType;
  request_type_display?: string;
  reason: AdminReturnReason;
  reason_display?: string;
  status: AdminReturnStatus;
  status_display?: string;
  quantity: number;
  refund_amount: number | string;
  customer_notes?: string;
  proof_images?: string[];
  admin_notes?: string;
  resolution_action?: string;
  /** Khoản hoàn của yêu cầu hủy đơn đã duyệt. */
  refund?: RefundInfo | null;
  created_at: string;
  updated_at: string;
}

export interface AdminReturnQueryParams {
  search?: string;
  status?: string;
  date_from?: string;
  date_to?: string;
  request_type?: string;
  reason?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}

export interface UpdateAdminReturnPayload {
  status: AdminReturnStatus;
  admin_notes?: string;
  resolution_action?: string;
  refund_amount?: number;
}


// ─── Plant Asset (Mã định danh từng cây cảnh & QR) ─────────────────────────

export type AssetStatus = "AVAILABLE" | "RENTED" | "MAINTENANCE" | "RESERVED" | "RETIRED" | "SOLD";

/** Trạng thái quản lý được đổi tay; các trạng thái khác do luồng đơn thuê cập nhật. */
export const MANUAL_ASSET_STATUSES: readonly AssetStatus[] = ["AVAILABLE", "MAINTENANCE", "RETIRED"];
export type AssetHealthCondition = "EXCELLENT" | "FAIR" | "NEEDS_CARE" | "DAMAGED";

export interface AdminPlantAsset {
  id: string;
  plant_detail: string;
  plant_id: string;
  plant_name: string;
  size?: string;
  sku: string;
  asset_code: string;
  status: AssetStatus;
  status_display?: string;
  health_condition: AssetHealthCondition;
  health_display?: string;
  current_location: string;
  notes?: string;
  primary_image?: string | null;
  care_guide?: string;
  description?: string;
  last_inspected_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminPlantAssetQueryParams {
  search?: string;
  plant_id?: string;
  detail_id?: string;
  status?: string;
  date_from?: string;
  date_to?: string;
  health?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}

export interface AdminAssetSummary {
  total: number;
  by_status: Record<AssetStatus, number>;
}

export type AssetHistoryKind =
  | "CREATED"
  | "RENTED"
  | "HANDOVER"
  | "CARE"
  | "DAMAGE"
  | "REPLACED_OUT"
  | "REPLACED_IN"
  | "RETURNED";

export interface AssetHistoryEvent {
  kind: AssetHistoryKind;
  title: string;
  at: string;
  detail: string;
  photo: string;
  contract_code: string;
  status?: string;
  at_return?: boolean;
}

export interface AdminAssetHistory {
  asset: AdminPlantAsset;
  events: AssetHistoryEvent[];
}

export interface BatchGenerateAssetsPayload {
  plant_detail_id: string;
  quantity: number;
  prefix?: string;
  location?: string;
}

export interface UpdateAdminPlantAssetPayload {
  plant_detail?: string;
  status?: AssetStatus;
  health_condition?: AssetHealthCondition;
  current_location?: string;
  notes?: string;
}



// ─── Admin Shipping Management Types (ShipPlants) ─────────────────────────

export type AdminShipmentStatus =
  | "PENDING"
  | "UNASSIGNED"
  | "ASSIGNED"
  | "SHIPPING"
  | "DELIVERING"
  | "DELIVERED_PENDING_CONFIRM"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELLED"
  | "FAILED";

export interface AdminShipper {
  id: string;
  full_name: string;
  email: string;
  phone?: string;
  role: string;
  user_role?: string;
  staff_code?: string;
}

export interface AdminShipment {
  id: string;
  tracking_code?: string;
  ship_code?: string;
  order?: string;
  purchase_order?: string;
  rental_contract?: string;
  order_code?: string;
  /** Đơn thuê cần hẹn giao lại vì chuyến này không thành. */
  redeliver_order?: string | null;
  order_total?: number | string;
  shipper?: string | null;
  staff?: string | null;
  staff_info?: AdminStaffProfile | null;
  shipper_name?: string;
  staff_name?: string;
  shipper_phone?: string;
  staff_phone?: string;
  shipper_email?: string;
  ship_type?: string;
  status: AdminShipmentStatus;
  status_display?: string;
  recipient_name: string;
  recipient_phone: string;
  shipping_address?: string;
  delivery_address?: string;
  cod_amount: number | string;
  cod_collected: number | string;
  proof_image?: string;
  shipper_notes?: string;
  admin_notes?: string;
  notes?: string;
  items_count?: number;
  plant_names?: string[];
  /** Cây cần chụp ảnh khi bàn giao, chỉ có ở vận đơn giao cây thuê. */
  handover_assets?: { id: string; asset_code: string; plant_name: string; size: string }[];
  /** Cây cần thu hồi, với vận đơn thu hồi cây thuê. */
  return_assets?: { id: string; asset_code: string; plant_name: string; size: string }[];
  /** Vận đơn đổi cây: cây hư mang về và cây mới đặt vào. */
  replacement?: {
    report: string;
    old_asset_code: string;
    new_asset_code: string;
    plant_name: string;
    size: string;
  } | null;
  assigned_at?: string | null;
  accepted_at?: string | null;
  is_accepted?: boolean;
  scheduled_date?: string | null;
  delivered_at?: string | null;
  delivered_date?: string | null;
  confirmed_at?: string | null;
  confirmed_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminShipmentQueryParams {
  search?: string;
  status?: string;
  date_from?: string;
  date_to?: string;
  shipper?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}

export interface UpdateAdminShipmentPayload {
  shipper?: string | null;
  staff?: string | null;
  status?: AdminShipmentStatus;
  proof_image?: string;
  shipper_notes?: string;
  admin_notes?: string;
  cod_collected?: number;
}

export interface AutoAssignResponse {
  success: boolean;
  processed_count?: number;
  assigned_count?: number;
  skipped_count?: number;
  shipments_processed?: number;
  shipments_assigned?: number;
  maintenance_processed?: number;
  maintenance_assigned?: number;
  returns_created?: number;
  tasks_generated?: number;
}

// ─── Admin Staff Workload & Config Types ──────────────────────────────────

export interface AdminStaffProfile {
  id: string;
  user: AdminUser;
  staff_code: string;
  department: string;
  position: string;
  is_available: boolean;
  service_areas: string[];
  max_daily_tasks: number;
  last_assigned_at?: string | null;
  active_tasks_today?: number;
  total_open_tasks?: number;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface UpdateAdminStaffPayload {
  is_available?: boolean;
  max_daily_tasks?: number;
  service_areas?: string[];
  department?: string;
  position?: string;
  notes?: string;
}

// ─── Admin Maintenance Tasks Types ────────────────────────────────────────

export type MaintenanceTaskStatus = "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type MaintenanceTaskType = "PERIODIC_CARE" | "ISSUE_CHECK" | "FOLLOW_UP_CARE";

/** Cây đang đặt tại nhà khách mà lượt chăm sóc phải kiểm. */
export interface CarePlant {
  asset: string;
  asset_code: string;
  plant_name: string;
  size: string;
}

/** Kết quả nhân viên ghi cho một cây trong lượt chăm sóc. */
export interface CarePlantCheck {
  id: string;
  asset: string;
  asset_code: string;
  health_status: MaintenanceHealthStatus;
  health_status_display?: string;
  photo: string;
  notes: string;
  /** Cây hư hại: nhân viên đánh giá nguyên nhân và mức độ tại chỗ. */
  damage_cause?: "NATURAL" | "CUSTOMER" | "";
  damage_severity?: "MINOR" | "MAJOR" | "LOST" | "";
  updated_at: string;
}
export type MaintenanceHealthStatus = "GOOD" | "NEEDS_CARE" | "DAMAGED";

export interface AdminMaintenanceTask {
  id: string;
  rental_contract: string;
  contract_code: string;
  delivery_address: string;
  recipient_name: string;
  recipient_phone: string;
  plant_names: string[];
  plants: CarePlant[];
  items: CarePlantCheck[];
  staff?: string | null;
  staff_name?: string;
  staff_phone?: string;
  task_code: string;
  task_type: MaintenanceTaskType;
  task_type_display?: string;
  title: string;
  scheduled_date: string;
  assigned_at?: string | null;
  completed_date?: string | null;
  status: MaintenanceTaskStatus;
  status_display?: string;
  health_status: MaintenanceHealthStatus;
  health_status_display?: string;
  proof_image?: string;
  reschedule_count: number;
  notes?: string;
  /** Khách xác nhận phiếu sau khi lượt hoàn thành; trống khi chưa xong. */
  customer_status?: CareCustomerStatus | "";
  customer_status_display?: string;
  customer_feedback?: string;
  customer_responded_at?: string | null;
  /** Quá thời điểm này mà khách chưa phản hồi thì phiếu tự xác nhận. */
  confirm_deadline?: string | null;
  /** Người nên phụ trách: nhân viên đã giao cây cho hợp đồng (chưa giao thì người chăm các chuyến trước). */
  suggested_staff?: string | null;
  created_at: string;
  updated_at: string;
}

export type CareCustomerStatus = "PENDING" | "CONFIRMED" | "AUTO_CONFIRMED" | "DISPUTED";

export interface AdminMaintenanceQueryParams {
  search?: string;
  status?: string;
  task_type?: string;
  staff?: string;
  unassigned?: boolean;
  date_from?: string;
  date_to?: string;
  page?: number;
  page_size?: number;
}

export interface UpdateAdminMaintenancePayload {
  staff?: string | null;
  status?: MaintenanceTaskStatus;
  health_status?: MaintenanceHealthStatus;
  notes?: string;
}
export * from "./contracts";
export * from "./damage";
export * from "./extension";
export * from "./invoice";
export * from "./buyout";
export * from "./closing";
export * from "./rentals";
