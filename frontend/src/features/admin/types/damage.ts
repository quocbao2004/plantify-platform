export type DamageStatus = "PENDING_REVIEW" | "REPLACING" | "RESOLVED";
export type DamageCause = "NATURAL" | "CUSTOMER";
export type DamageSeverity = "MINOR" | "MAJOR" | "LOST";
export type CompensationStatus = "NONE" | "PENDING" | "DISPUTED" | "ACCEPTED" | "WAIVED";

/** Biên bản hư hỏng một cây: nhân viên phát hiện, quản lý đánh giá, đổi cây và bồi thường (mục 4.6). */
export interface PlantDamageReport {
  id: string;
  contract: string;
  contract_code: string;
  order_code: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  asset: string;
  asset_code: string;
  plant_name: string;
  size: string;
  source_task_code: string;
  /** Phát hiện lúc thu hồi: chỉ tính bồi thường, không đổi cây. */
  at_return: boolean;
  evidence_photo: string;
  staff_notes: string;
  status: DamageStatus;
  status_display: string;
  cause: DamageCause | "";
  cause_display: string;
  severity: DamageSeverity | "";
  severity_display: string;
  assessment_notes: string;
  assessed_at: string | null;
  reference_price: string;
  compensation_amount: string;
  compensation_status: CompensationStatus;
  compensation_status_display: string;
  complaint_deadline: string | null;
  complaint: string;
  complained_at: string | null;
  complaint_response: string;
  complaint_resolved_at: string | null;
  replacement_asset_code: string;
  replacement_date: string | null;
  replacement_status_display: string;
  replaced_at: string | null;
  created_at: string;
}

export interface ReplacementCandidate {
  id: string;
  asset_code: string;
  health: string;
}

export interface AssessDamagePayload {
  cause: DamageCause | "";
  severity: DamageSeverity | "";
  notes: string;
  /** false: không đổi cây, chỉ tính bồi thường nếu do khách. */
  approve?: boolean;
  replacement_asset?: string | null;
  delivery_date?: string | null;
}
