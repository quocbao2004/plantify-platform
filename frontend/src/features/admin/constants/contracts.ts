import type { BadgeVariant } from "@/components/common/BadgeCommon";
import type {
  DynamicFieldGroup,
  DynamicFieldItem,
} from "@/components/common/DocumentTemplateEditorCommon";
import { LABELS } from "@/constants/labels";

export const DEFAULT_RENTAL_DEPOSIT_PERCENT = 20;
export const DEFAULT_CONTRACT_CARE_FREQ = "2";
export const DEFAULT_CONTRACT_CARE_DAYS = "Thứ 2 và Thứ 5";
export const DEFAULT_CONTRACT_PAYMENT_CYCLE = "1";
export const DEFAULT_CONTRACT_CODE_SUFFIX = "HĐTC-KB";

export const ADMIN_CONTRACT_STATUS = {
  DRAFT: "DRAFT",
  ACTIVE: "ACTIVE",
  COMPLETED: "COMPLETED",
  TERMINATED: "TERMINATED",
} as const;

export type AdminContractStatus =
  (typeof ADMIN_CONTRACT_STATUS)[keyof typeof ADMIN_CONTRACT_STATUS];

export const ADMIN_CONTRACT_STATUS_CONFIG: Record<
  AdminContractStatus,
  { label: string; variant: BadgeVariant; dotColor: string }
> = {
  DRAFT: {
    label: LABELS.admin.CONTRACTS_STATUS_DRAFT,
    variant: "warning",
    dotColor: "bg-amber-500",
  },
  ACTIVE: {
    label: LABELS.admin.CONTRACTS_STATUS_ACTIVE,
    variant: "success",
    dotColor: "bg-emerald-500",
  },
  COMPLETED: {
    label: LABELS.admin.CONTRACTS_STATUS_COMPLETED,
    variant: "info",
    dotColor: "bg-blue-500",
  },
  TERMINATED: {
    label: LABELS.admin.CONTRACTS_STATUS_TERMINATED,
    variant: "error",
    dotColor: "bg-rose-500",
  },
};

export const ADMIN_CONTRACT_STATUS_OPTIONS = [
  { value: ADMIN_CONTRACT_STATUS.DRAFT, label: LABELS.admin.CONTRACTS_STATUS_DRAFT },
  { value: ADMIN_CONTRACT_STATUS.ACTIVE, label: LABELS.admin.CONTRACTS_STATUS_ACTIVE },
  { value: ADMIN_CONTRACT_STATUS.COMPLETED, label: LABELS.admin.CONTRACTS_STATUS_COMPLETED },
  { value: ADMIN_CONTRACT_STATUS.TERMINATED, label: LABELS.admin.CONTRACTS_STATUS_TERMINATED },
] as const;

export const ADMIN_CONTRACT_PAGE_TABS = [
  { key: "contracts", label: LABELS.admin.CONTRACTS_TAB_LIST },
  { key: "templates", label: LABELS.admin.CONTRACTS_TAB_TEMPLATE },
] as const;

export type AdminContractPageTabKey =
  (typeof ADMIN_CONTRACT_PAGE_TABS)[number]["key"];

export const CONTRACT_DYNAMIC_FIELD_GROUPS: readonly DynamicFieldGroup[] = [
  { key: "general", label: LABELS.admin.DOC_GROUP_GENERAL },
  { key: "lessor", label: LABELS.admin.DOC_GROUP_LESSOR },
  { key: "lessee", label: LABELS.admin.DOC_GROUP_LESSEE },
  { key: "order", label: LABELS.admin.DOC_GROUP_ORDER },
  { key: "contract", label: LABELS.admin.DOC_GROUP_CONTRACT },
] as const;

export const CONTRACT_DYNAMIC_FIELDS: readonly DynamicFieldItem[] = [
  { key: "contract_code", label: "Số hợp đồng", group: "general" },
  { key: "sign_day", label: "Ngày ký", group: "general" },
  { key: "sign_month", label: "Tháng ký", group: "general" },
  { key: "sign_year", label: "Năm ký", group: "general" },
  { key: "contract_location", label: "Địa điểm ký", group: "general" },

  { key: "lessor_name", label: "Tên Bên A (K&B)", group: "lessor" },
  { key: "lessor_address", label: "Địa chỉ Bên A", group: "lessor" },
  { key: "lessor_tax_code", label: "Mã số thuế Bên A", group: "lessor" },
  { key: "lessor_representative", label: "Người đại diện Bên A", group: "lessor" },
  { key: "lessor_position", label: "Chức vụ Bên A", group: "lessor" },
  { key: "lessor_phone", label: "SĐT Bên A", group: "lessor" },
  { key: "lessor_email", label: "Email Bên A", group: "lessor" },
  { key: "lessor_bank_account", label: "Số TK ngân hàng Bên A", group: "lessor" },
  { key: "lessor_bank_name", label: "Ngân hàng Bên A", group: "lessor" },

  { key: "lessee_name", label: "Tên Bên B (Khách)", group: "lessee" },
  { key: "lessee_address", label: "Địa chỉ Bên B", group: "lessee" },
  { key: "lessee_id_or_tax", label: "CCCD / MST Bên B", group: "lessee" },
  { key: "lessee_representative", label: "Người đại diện Bên B", group: "lessee" },
  { key: "lessee_position", label: "Chức vụ Bên B", group: "lessee" },
  { key: "lessee_phone", label: "SĐT Bên B", group: "lessee" },
  { key: "lessee_email", label: "Email Bên B", group: "lessee" },
  { key: "delivery_address", label: "Địa điểm đặt cây", group: "lessee" },

  { key: "plant_items_table", label: "Bảng danh mục cây & mã QR", group: "order" },
  { key: "rental_months", label: "Số tháng thuê", group: "order" },
  { key: "start_date", label: "Ngày bắt đầu thuê", group: "order" },
  { key: "end_date", label: "Ngày kết thúc thuê", group: "order" },
  { key: "delivery_date", label: "Ngày giao cây", group: "order" },
  { key: "shipping_fee", label: "Phí vận chuyển 2 chiều", group: "order" },

  { key: "monthly_rental_amount", label: "Tiền thuê / tháng", group: "contract" },
  { key: "monthly_rental_amount_words", label: "Tiền thuê bằng chữ", group: "contract" },
  { key: "deposit_amount", label: "Tiền đặt cọc", group: "contract" },
  { key: "deposit_percent", label: "Phần trăm cọc (%)", group: "contract" },
  { key: "payment_cycle_months", label: "Kỳ hạn thanh toán (tháng)", group: "contract" },
  { key: "care_frequency_per_week", label: "Số lần chăm sóc / tuần", group: "contract" },
  { key: "care_weekdays", label: "Thứ chăm sóc hàng tuần", group: "contract" },
] as const;
