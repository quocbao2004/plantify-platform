import { LABELS } from "@/constants/labels";
import type {
  ConsultationStatus,
  ConsultationTopic,
  LightCondition,
  SpaceType,
} from "../types";

const T = LABELS.consultations;

export const CONSULTATION_TOPIC_OPTIONS: { value: ConsultationTopic; label: string }[] = [
  { value: "BUY", label: T.TOPIC_LABELS.BUY },
  { value: "RENT", label: T.TOPIC_LABELS.RENT },
  { value: "CARE", label: T.TOPIC_LABELS.CARE },
  { value: "SPACE", label: T.TOPIC_LABELS.SPACE },
  { value: "OTHER", label: T.TOPIC_LABELS.OTHER },
];

export const CONSULTATION_SPACE_OPTIONS: { value: SpaceType | ""; label: string }[] = [
  { value: "", label: T.SELECT_OPTION_DEFAULT },
  { value: "LIVING_ROOM", label: T.SPACE_LABELS.LIVING_ROOM },
  { value: "BEDROOM", label: T.SPACE_LABELS.BEDROOM },
  { value: "OFFICE", label: T.SPACE_LABELS.OFFICE },
  { value: "BALCONY", label: T.SPACE_LABELS.BALCONY },
  { value: "OTHER", label: T.SPACE_LABELS.OTHER },
];

export const CONSULTATION_LIGHT_OPTIONS: { value: LightCondition | ""; label: string }[] = [
  { value: "", label: T.SELECT_OPTION_DEFAULT },
  { value: "LOW", label: T.LIGHT_LABELS.LOW },
  { value: "MEDIUM", label: T.LIGHT_LABELS.MEDIUM },
  { value: "HIGH", label: T.LIGHT_LABELS.HIGH },
];

export const CONSULTATION_STATUS_BADGE: Record<
  ConsultationStatus,
  { label: string; variant: "warning" | "info" | "success" | "error" }
> = {
  PENDING: { label: T.TAB_PENDING, variant: "warning" },
  IN_PROGRESS: { label: T.TAB_IN_PROGRESS, variant: "info" },
  COMPLETED: { label: T.TAB_COMPLETED, variant: "success" },
  CANCELLED: { label: T.TAB_CANCELLED, variant: "error" },
};

export const CONSULTATION_ADMIN_TABS: { value: "" | ConsultationStatus; label: string }[] = [
  { value: "", label: T.TAB_ALL },
  { value: "PENDING", label: T.TAB_PENDING },
  { value: "IN_PROGRESS", label: T.TAB_IN_PROGRESS },
  { value: "COMPLETED", label: T.TAB_COMPLETED },
  { value: "CANCELLED", label: T.TAB_CANCELLED },
];

export const CONSULTATION_MIN_NOTES_LENGTH = 10;
export const CONSULTATION_DEFAULT_TOPIC: ConsultationTopic = "BUY";
export const CONSULTATION_MS_PER_SECOND = 1000;
