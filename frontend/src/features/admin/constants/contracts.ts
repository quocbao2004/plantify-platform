import type { JSONContent } from "@tiptap/react";
import type { BadgeVariant } from "@/components/common/BadgeCommon";
import { LABELS } from "@/constants/labels";
import S from "@/constants/statusLabels.json";
import type {
  ContractFieldType,
  ContractStatus,
  ContractTemplateKind,
  LesseeInfo,
  LessorProfile,
} from "../types";

export const CONTRACT_STATUS_CONFIG: Record<
  ContractStatus,
  { label: string; variant: BadgeVariant }
> = {
  DRAFT: { label: S.contract.DRAFT, variant: "warning" },
  ACTIVE: { label: S.contract.ACTIVE, variant: "success" },
  SETTLING: { label: S.contract.SETTLING, variant: "info" },
  COMPLETED: { label: S.contract.COMPLETED, variant: "neutral" },
  TERMINATED: { label: S.contract.TERMINATED, variant: "error" },
};

export const CONTRACT_STATUS_OPTIONS = [
  { value: "", label: LABELS.contracts.FILTER_ALL },
  ...Object.entries(CONTRACT_STATUS_CONFIG).map(([value, { label }]) => ({ value, label })),
];

export const CONTRACT_PAGE_SIZE = 20;

export const TEMPLATE_KIND_LABELS: Record<ContractTemplateKind, string> = {
  CONTRACT: "Mẫu hợp đồng",
  HEADER: "Đầu trang",
  FOOTER: "Chân trang",
};

export const TEMPLATE_KINDS = Object.keys(TEMPLATE_KIND_LABELS) as ContractTemplateKind[];

export const isTemplateKind = (value: string | null): value is ContractTemplateKind =>
  TEMPLATE_KINDS.some((kind) => kind === value);

interface TextFieldConfig<Name> {
  name: Name;
  label: string;
  maxLength: number;
}

export const LESSEE_FIELDS: readonly TextFieldConfig<keyof LesseeInfo>[] = [
  { name: "name", label: "Họ tên / Tên công ty", maxLength: 255 },
  { name: "id_number", label: "CCCD / Mã số thuế", maxLength: 50 },
  { name: "phone", label: "Số điện thoại", maxLength: 20 },
  { name: "email", label: "Email", maxLength: 254 },
  { name: "address", label: "Địa chỉ", maxLength: 500 },
  { name: "representative", label: "Người đại diện (nếu là công ty)", maxLength: 255 },
  { name: "position", label: "Chức vụ", maxLength: 100 },
];

export const LESSOR_FIELDS: readonly TextFieldConfig<keyof LessorProfile>[] = [
  { name: "name", label: "Tên cửa hàng", maxLength: 255 },
  { name: "tax_code", label: "Mã số thuế", maxLength: 20 },
  { name: "address", label: "Địa chỉ", maxLength: 500 },
  { name: "phone", label: "Số điện thoại", maxLength: 20 },
  { name: "representative", label: "Người đại diện", maxLength: 255 },
  { name: "position", label: "Chức vụ", maxLength: 100 },
  { name: "email", label: "Email", maxLength: 254 },
  { name: "bank_account", label: "Số tài khoản", maxLength: 50 },
  { name: "bank_name", label: "Ngân hàng", maxLength: 255 },
];

export const EMPTY_LESSEE: LesseeInfo = {
  name: "",
  address: "",
  id_number: "",
  representative: "",
  position: "",
  phone: "",
  email: "",
};

export const EMPTY_DOCUMENT: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

/** Khớp với FIELD_FORMATS ở backend/apps/rentals/constants/contracts.py. */
export const FIELD_FORMAT_OPTIONS: Record<
  ContractFieldType,
  readonly { value: string; label: string }[]
> = {
  text: [
    { value: "default", label: "Giữ nguyên" },
    { value: "uppercase", label: "VIẾT HOA" },
  ],
  money: [
    { value: "default", label: "1.500.000 đồng" },
    { value: "words", label: "Bằng chữ" },
  ],
  date: [
    { value: "default", label: "31/12/2026" },
    { value: "long", label: "ngày 31 tháng 12 năm 2026" },
  ],
};

export const FIELD_CONDITION_OPTIONS = [
  { value: "always", label: LABELS.documentEditor.CONDITION_ALWAYS },
  { value: "hide_if_empty", label: LABELS.documentEditor.CONDITION_HIDE },
];

export const FONT_SIZES = [10, 11, 12, 13, 14, 16, 18, 20, 24] as const;
export const HEADING_LEVELS = [1, 2, 3] as const;
export const COLUMN_COUNTS = [2, 3] as const;
export const DEFAULT_TEXT_COLOR = "#18181b";
export const TEXT_COLORS = [
  { value: DEFAULT_TEXT_COLOR, label: "Đen" },
  { value: "#71717a", label: "Xám" },
  { value: "#285a45", label: "Xanh lá" },
  { value: "#1d4ed8", label: "Xanh dương" },
  { value: "#b91c1c", label: "Đỏ" },
  { value: "#c2410c", label: "Cam" },
] as const;
