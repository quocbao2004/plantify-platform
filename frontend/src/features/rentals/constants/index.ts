import { LABELS } from "@/constants/labels";

export const RENTAL_DEPOSIT_RATE = 0.2;
export const DEFAULT_RENTAL_MONTHS = 3;
export const DEFAULT_RENTAL_CARE_FREQ = "2";
export const DEFAULT_RENTAL_CARE_DAYS = "Thứ 2 và Thứ 5";
export const DEFAULT_RENTAL_PAYMENT_CYCLE = "1";

export const RENTAL_DURATION_MONTH_VALUES = [1, 3, 6, 12] as const;

export const RENTAL_DURATION_MONTH_OPTIONS = RENTAL_DURATION_MONTH_VALUES.map(
  (months) => ({
    value: String(months),
    label: LABELS.rentals.BOOKING_MONTH_OPTION(months),
  })
);
