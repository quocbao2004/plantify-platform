import type { JSONContent } from "@tiptap/react";

export type ContractStatus = "DRAFT" | "ACTIVE" | "SETTLING" | "COMPLETED" | "TERMINATED";
export type ContractTemplateKind = "CONTRACT" | "HEADER" | "FOOTER";
export type ContractFieldType = "text" | "money" | "date";

export interface ContractField {
  key: string;
  label: string;
  type: ContractFieldType;
}

export interface ContractFieldGroup {
  key: string;
  label: string;
  fields: ContractField[];
}

export interface ContractFieldRegistry {
  groups: ContractFieldGroup[];
  components: { key: string; label: string }[];
}

export interface LessorProfile {
  name: string;
  address: string;
  tax_code: string;
  representative: string;
  position: string;
  phone: string;
  email: string;
  bank_account: string;
  bank_name: string;
}

/** Thông tin cửa hàng kèm các ô còn trống (in "......") và các ô còn giá trị mẫu của bản demo. */
export interface LessorProfileState extends LessorProfile {
  missing_fields: (keyof LessorProfile)[];
  sample_fields: (keyof LessorProfile)[];
}

export interface LesseeInfo {
  name: string;
  address: string;
  id_number: string;
  representative: string;
  position: string;
  phone: string;
  email: string;
}

export interface PageRegions {
  header: string | null;
  footer: string | null;
  repeat_header: boolean;
  repeat_footer: boolean;
}

export interface ContractTemplateSummary {
  id: string;
  name: string;
  kind: ContractTemplateKind;
  kind_display: string;
  is_default: boolean;
  updated_at: string;
}

export interface ContractTemplatePayload extends PageRegions {
  name: string;
  kind: ContractTemplateKind;
  content: JSONContent;
  is_default: boolean;
}

export interface ContractTemplate extends ContractTemplatePayload {
  id: string;
}

export interface RentalContractSummary {
  id: string;
  contract_code: string;
  rental_order: string;
  order_code: string;
  customer_name: string;
  customer_phone: string;
  signed_date: string | null;
  start_date: string;
  end_date: string;
  total_value: string;
  deposit_amount: string;
  status: ContractStatus;
  status_display: string;
  created_at: string;
}

export interface RentalContractPayload extends PageRegions {
  rental_order: string;
  contract_code: string;
  signed_date: string | null;
  start_date: string;
  end_date: string;
  total_value: string;
  deposit_amount: string;
  lessee_info: LesseeInfo;
  content: JSONContent;
}

export interface RentalContract extends RentalContractPayload {
  id: string;
  order_code: string;
  customer_name: string;
  status: ContractStatus;
  status_display: string;
}

export interface ContractPreviewPayload extends PageRegions {
  rental_order: string | null;
  contract_code: string;
  signed_date: string | null;
  start_date: string | null;
  end_date: string | null;
  total_value: string | null;
  deposit_amount: string | null;
  lessee_info: LesseeInfo;
  content: JSONContent;
}

export interface ContractableOrder {
  id: string;
  order_code: string;
  user_email: string;
  start_date: string;
  end_date: string;
  total_rental_amount: string;
  deposit_amount: string;
  delivery_address: string;
  recipient_name: string;
  recipient_phone: string;
  /** Trống với đơn không gửi từ trang đăng ký thuê. */
  lessee_info: Partial<LesseeInfo>;
}

export interface RentalContractQueryParams {
  search?: string;
  status?: ContractStatus;
  page?: number;
}

export interface ContractStatusPayload {
  status: ContractStatus;
  signed_date?: string;
}
