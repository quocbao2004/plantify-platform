export type ConsultationTopic = "BUY" | "RENT" | "CARE" | "SPACE" | "OTHER";
export type SpaceType = "LIVING_ROOM" | "BEDROOM" | "OFFICE" | "BALCONY" | "OTHER";
export type LightCondition = "LOW" | "MEDIUM" | "HIGH";
export type ConsultationStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export interface ConsultationRequestItem {
  id: string;
  request_code: string;
  customer_name: string;
  phone: string;
  email: string;
  topic: ConsultationTopic;
  topic_label: string;
  plant: string | null;
  plant_name: string;
  plant_slug: string;
  plant_image: string | null;
  space_type: SpaceType | "";
  space_type_label: string;
  light_condition: LightCondition | "";
  light_condition_label: string;
  budget_range: string;
  preferred_contact_time: string;
  notes: string;
  status: ConsultationStatus;
  status_label: string;
  consultation_result: string;
  cancel_reason: string;
  contacted_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminConsultationRequestItem extends ConsultationRequestItem {
  assigned_to: string | null;
  assigned_to_name: string;
  internal_note: string;
}

export interface CreateConsultationPayload {
  customer_name: string;
  phone: string;
  email?: string;
  topic: ConsultationTopic;
  plant?: string | null;
  space_type?: SpaceType | "";
  light_condition?: LightCondition | "";
  budget_range?: string;
  preferred_contact_time?: string;
  notes: string;
  website?: string;
  form_elapsed_seconds?: number;
}

export interface AdminUpdateConsultationPayload {
  status?: ConsultationStatus;
  consultation_result?: string;
  internal_note?: string;
  cancel_reason?: string;
}

export interface ConsultationSummary {
  total: number;
  pending: number;
  in_progress: number;
  completed: number;
  cancelled: number;
}
