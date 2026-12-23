import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { SelectCommon, type SelectOption } from "@/components/common/SelectCommon";
import { formatNumberWithDots, parseNumberFromDots } from "@/utils";
import type {
  AdminPlantDetailItem,
  AdminPlantServiceType,
  AdminPlantVariantInput,
} from "../types";

const T = LABELS.admin;

/** Thứ tự size quen thuộc; size khác (nếu có trong dữ liệu cũ) xếp sau. */
export const PLANT_SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL"] as const;

/** Một dòng size trong form; số tiền giữ dạng chuỗi có dấu chấm để gõ dễ. */
export interface VariantRow {
  key: string;
  id?: string;
  size: string;
  height: string;
  salePrice: string;
  rentalPrice: string;
  stock: string;
}

let rowSeq = 0;
const nextKey = () => `variant-${++rowSeq}`;

const sizeRank = (size: string) => {
  const rank = PLANT_SIZE_ORDER.indexOf(size.toUpperCase() as (typeof PLANT_SIZE_ORDER)[number]);
  return rank === -1 ? PLANT_SIZE_ORDER.length : rank;
};

/** Xếp các size theo thứ tự XS, S, M, L, XL, XXL. */
export const sortDetailsBySize = <D extends { size?: string }>(details: readonly D[]): D[] =>
  [...details].sort((a, b) => sizeRank(a.size ?? "") - sizeRank(b.size ?? ""));

export const newVariantRow =(size = "", stock = "1"): VariantRow => ({
  key: nextKey(),
  size,
  height: "",
  salePrice: "",
  rentalPrice: "",
  stock,
});

export const variantRowsFromDetails = (details: AdminPlantDetailItem[] | undefined): VariantRow[] => {
  if (!details?.length) return [newVariantRow("M")];
  return sortDetailsBySize(details).map((d) => ({
      key: nextKey(),
      id: d.id,
      size: (d.size ?? "").toUpperCase(),
      height: d.height !== null && d.height !== undefined ? String(Number(d.height)) : "",
      salePrice: formatNumberWithDots(Math.round(Number(d.sale_price ?? 0)) || ""),
      rentalPrice: formatNumberWithDots(Math.round(Number(d.rental_price ?? 0)) || ""),
      stock: String(d.stock_quantity ?? 0),
    }));
};

/** Trả về thông báo lỗi nếu danh sách size chưa hợp lệ. */
export const validateVariantRows = (rows: VariantRow[]): string | undefined => {
  const sizes = rows.map((r) => r.size.trim().toUpperCase());
  if (sizes.some((s) => !s)) return T.PLANTS_VARIANTS_ERROR_SIZE_REQUIRED;
  if (new Set(sizes).size !== sizes.length) return T.PLANTS_VARIANTS_ERROR_SIZE_DUPLICATE;
  return undefined;
};

export const variantRowsToPayload = (
  rows: VariantRow[],
  serviceType: AdminPlantServiceType,
): AdminPlantVariantInput[] =>
  rows.map((r) => ({
    ...(r.id ? { id: r.id } : {}),
    size: r.size.trim().toUpperCase(),
    height: r.height.trim() ? Number(r.height) : null,
    sale_price: parseNumberFromDots(r.salePrice),
    rental_price: serviceType === "BUY_ONLY" ? 0 : parseNumberFromDots(r.rentalPrice),
    stock_quantity: parseNumberFromDots(r.stock),
  }));

interface AdminPlantVariantsEditorProps {
  rows: VariantRow[];
  onChange: (rows: VariantRow[]) => void;
  serviceType: AdminPlantServiceType;
  disabled?: boolean;
  error?: string;
}

const cellInput = "px-2.5 py-2 text-sm";

export const AdminPlantVariantsEditor: React.FC<AdminPlantVariantsEditorProps> = ({
  rows,
  onChange,
  serviceType,
  disabled = false,
  error,
}) => {
  const canRent = serviceType !== "BUY_ONLY";
  const priceLabel = serviceType === "RENT_ONLY" ? T.PLANTS_VARIANTS_PLANT_VALUE : T.PLANTS_VARIANTS_SALE_PRICE;
  const used = new Set(rows.map((r) => r.size.toUpperCase()));

  const update = (key: string, patch: Partial<VariantRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const sizeOptions = (current: string): SelectOption[] => {
    const choices = PLANT_SIZE_ORDER.filter((s) => s === current || !used.has(s));
    const extra = current && !PLANT_SIZE_ORDER.includes(current as never) ? [current] : [];
    return [
      ...(current ? [] : [{ value: "", label: "—" }]),
      ...[...choices, ...extra].map((s) => ({ value: s, label: s })),
    ];
  };

  const addRow = () => {
    // Gợi ý size lớn kế tiếp (S, M -> L); hết chỗ phía trên thì lấy size trống đầu tiên.
    const largest = Math.max(-1, ...rows.map((r) => PLANT_SIZE_ORDER.indexOf(r.size as never)));
    const free =
      PLANT_SIZE_ORDER.slice(largest + 1).find((s) => !used.has(s)) ??
      PLANT_SIZE_ORDER.find((s) => !used.has(s)) ??
      "";
    onChange([...rows, newVariantRow(free)]);
  };

  const grid = "grid grid-cols-[72px_72px_minmax(0,1fr)_minmax(0,1fr)_64px_32px] gap-2 items-center";

  return (
    <div className="space-y-2 p-3.5 rounded-xl bg-surface-50 border border-surface-200/80">
      <div>
        <p className="text-xs font-semibold text-surface-700">{T.PLANTS_VARIANTS_TITLE}</p>
        <p className="text-[11px] text-surface-500">{T.PLANTS_VARIANTS_HINT}</p>
      </div>

      <div className={`${grid} text-[11px] font-semibold text-surface-500`}>
        <span>{T.PLANTS_VARIANTS_SIZE}</span>
        <span>{T.PLANTS_VARIANTS_HEIGHT}</span>
        <span>{priceLabel}</span>
        <span className={canRent ? "" : "opacity-50"}>{T.PLANTS_VARIANTS_RENTAL_PRICE}</span>
        <span>{T.PLANTS_VARIANTS_STOCK}</span>
        <span />
      </div>

      {rows.map((row) => (
        <div key={row.key} className={grid} data-testid="plant-variant-row">
          <SelectCommon
            aria-label={T.PLANTS_VARIANTS_SIZE}
            options={sizeOptions(row.size)}
            value={row.size}
            onChange={(e) => update(row.key, { size: e.target.value })}
            disabled={disabled}
            className={cellInput}
          />
          <TextFieldCommon
            aria-label={T.PLANTS_VARIANTS_HEIGHT}
            inputMode="decimal"
            value={row.height}
            onChange={(e) => update(row.key, { height: e.target.value.replace(/[^\d.]/g, "") })}
            disabled={disabled}
            className={cellInput}
          />
          <TextFieldCommon
            aria-label={priceLabel}
            inputMode="numeric"
            placeholder="0"
            value={row.salePrice}
            onChange={(e) => update(row.key, { salePrice: formatNumberWithDots(e.target.value) })}
            disabled={disabled}
            className={cellInput}
          />
          <TextFieldCommon
            aria-label={T.PLANTS_VARIANTS_RENTAL_PRICE}
            inputMode="numeric"
            placeholder="0"
            value={canRent ? row.rentalPrice : ""}
            onChange={(e) => update(row.key, { rentalPrice: formatNumberWithDots(e.target.value) })}
            disabled={disabled || !canRent}
            className={cellInput}
          />
          <TextFieldCommon
            aria-label={T.PLANTS_VARIANTS_STOCK}
            inputMode="numeric"
            value={row.stock}
            onFocus={(e) => e.target.select()}
            onChange={(e) => update(row.key, { stock: e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "") })}
            disabled={disabled}
            className={cellInput}
          />
          <ButtonCommon
            type="button"
            variant="unstyled"
            size="unstyled"
            aria-label={T.PLANTS_VARIANTS_REMOVE(row.size)}
            title={T.PLANTS_VARIANTS_REMOVE(row.size)}
            onClick={() => onChange(rows.filter((r) => r.key !== row.key))}
            disabled={disabled || rows.length === 1}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-surface-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <Trash2 className="w-4 h-4" />
          </ButtonCommon>
        </div>
      ))}

      {error && <p className="text-[11px] text-rose-500">{error}</p>}

      {used.size < PLANT_SIZE_ORDER.length && (
        <ButtonCommon
          type="button"
          variant="unstyled"
          size="unstyled"
          onClick={addRow}
          disabled={disabled}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:text-brand-dark hover:underline"
        >
          <Plus className="w-3 h-3" />
          {T.PLANTS_VARIANTS_ADD}
        </ButtonCommon>
      )}
    </div>
  );
};
