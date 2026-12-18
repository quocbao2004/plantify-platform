const STARS = [1, 2, 3, 4, 5];

/** Hàng sao; có `onChange` thì bấm để chọn số sao. */
export function StarRating({
  value,
  onChange,
  size = "text-base",
  label,
}: {
  value: number;
  onChange?: (value: number) => void;
  size?: string;
  label: string;
}) {
  if (!onChange) {
    return (
      <span className={`${size} tracking-tight text-amber-500`} role="img" aria-label={label}>
        {STARS.map((star) => (star <= Math.round(value) ? "★" : "☆")).join("")}
      </span>
    );
  }
  return (
    <span role="radiogroup" aria-label={label} className={`${size} inline-flex gap-0.5`}>
      {STARS.map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={star === value}
          aria-label={`${star} sao`}
          className={star <= value ? "text-amber-500" : "text-surface-300 hover:text-amber-300"}
          onClick={() => onChange(star)}
        >
          ★
        </button>
      ))}
    </span>
  );
}
