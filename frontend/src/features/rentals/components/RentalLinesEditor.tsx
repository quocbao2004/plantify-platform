import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Sprout, Trash2 } from "lucide-react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { LoadingOverlay } from "@/components/common/LoadingOverlay";
import { ModalCommon } from "@/components/common/ModalCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import { productsApi } from "@/features/catalog/api/productsApi";
import type { Product, ProductVariant } from "@/features/catalog/types";
import { MAX_RENTAL_LINES, MAX_RENTAL_QUANTITY } from "../constants";
import type { RentalQuote } from "../types";
import { mediaUrl } from "@/utils/mediaUrl";

const T = LABELS.rentals;

/** Một loại cây (đúng size) trong đơn thuê; số lượng giữ dạng chuỗi để khách xóa rồi gõ lại. */
export interface RentalLine {
  variantId: string;
  name: string;
  size: string;
  image?: string;
  quantity: string;
}

export const lineFrom = (product: Product, variant: ProductVariant): RentalLine => ({
  variantId: variant.id,
  name: product.name,
  size: variant.size_display,
  image: product.primary_image,
  quantity: "1",
});

export const isValidLineQuantity = (value: string) => {
  const quantity = Number(value);
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_RENTAL_QUANTITY;
};

interface RentalLinesEditorProps {
  lines: RentalLine[];
  onChange: (lines: RentalLine[]) => void;
  quoteItems?: RentalQuote["items"];
}

export function RentalLinesEditor({ lines, onChange, quoteItems }: RentalLinesEditorProps) {
  const [picking, setPicking] = useState(false);
  const canAdd = lines.length < MAX_RENTAL_LINES;

  const update = (variantId: string, quantity: string) =>
    onChange(lines.map((line) => (line.variantId === variantId ? { ...line, quantity } : line)));

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-surface-700">{T.PLANTS_HEADING}</p>
      <ul className="space-y-3">
        {lines.map((line) => {
          const available = quoteItems?.find((item) => item.plant_detail === line.variantId)?.available_quantity;
          const valid = isValidLineQuantity(line.quantity);
          return (
            <li
              key={line.variantId}
              className="flex flex-wrap items-start gap-3 rounded-xl border border-surface-200 p-3 sm:flex-nowrap"
            >
              {line.image ? (
                <img src={mediaUrl(line.image)} alt="" className="h-14 w-14 shrink-0 rounded-lg border border-surface-200 object-cover" />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-surface-200 bg-surface-50 text-brand">
                  <Sprout className="h-5 w-5" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-surface-900">{line.name}</p>
                <p className="text-sm text-surface-500">{line.size}</p>
                {available !== undefined ? (
                  <p className="mt-0.5 text-xs text-surface-400">{T.AVAILABLE_LEFT(available)}</p>
                ) : null}
              </div>
              <div className="w-28 shrink-0">
                <TextFieldCommon
                  label={LABELS.catalog.QUANTITY_LABEL}
                  hideLabel
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_RENTAL_QUANTITY}
                  value={line.quantity}
                  error={valid ? undefined : T.QUANTITY_INVALID(MAX_RENTAL_QUANTITY)}
                  onChange={(event) => update(line.variantId, event.target.value)}
                />
              </div>
              <ButtonCommon
                type="button"
                variant="ghost"
                size="sm"
                aria-label={T.REMOVE_PLANT(line.name)}
                title={T.REMOVE_PLANT(line.name)}
                disabled={lines.length === 1}
                onClick={() => onChange(lines.filter((item) => item.variantId !== line.variantId))}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </ButtonCommon>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <ButtonCommon type="button" variant="outline" size="sm" disabled={!canAdd} onClick={() => setPicking(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {T.ADD_PLANT}
        </ButtonCommon>
        {!canAdd ? <span className="text-xs text-surface-500">{T.MAX_LINES(MAX_RENTAL_LINES)}</span> : null}
      </div>

      <ModalCommon open={picking} onClose={() => setPicking(false)} title={T.PICKER_TITLE} className="max-w-2xl">
        {picking ? (
          <RentalPlantPicker
            chosen={new Set(lines.map((line) => line.variantId))}
            onPick={(product, variant) => {
              onChange([...lines, lineFrom(product, variant)]);
              if (lines.length + 1 >= MAX_RENTAL_LINES) setPicking(false);
            }}
          />
        ) : null}
      </ModalCommon>
    </div>
  );
}

interface RentalPlantPickerProps {
  chosen: Set<string>;
  onPick: (product: Product, variant: ProductVariant) => void;
}

function RentalPlantPicker({ chosen, onPick }: RentalPlantPickerProps) {
  const [search, setSearch] = useState("");
  const term = useDeferredValue(search.trim());
  const products = useQuery({
    queryKey: ["rental-plant-picker", term],
    queryFn: () => productsApi.getProducts({ search: term || undefined, can_rent: true, page_size: 20 }),
    meta: { silentError: true },
  });
  const rows = (products.data?.results ?? [])
    .map((product) => ({
      product,
      variants: (product.variants ?? []).filter((variant) => variant.can_rent && variant.is_active),
    }))
    .filter((row) => row.variants.length > 0);

  return (
    <div className="space-y-4">
      <TextFieldCommon
        label={T.PICKER_SEARCH}
        hideLabel
        placeholder={T.PICKER_SEARCH}
        value={search}
        autoFocus
        onChange={(event) => setSearch(event.target.value)}
      />
      {products.isLoading ? (
        <LoadingOverlay />
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-surface-500">{T.PICKER_EMPTY}</p>
      ) : (
        <ul className="max-h-[60vh] divide-y divide-surface-100 overflow-y-auto">
          {rows.map(({ product, variants }) => (
            <li key={product.id} className="flex items-start gap-3 py-3">
              {product.primary_image ? (
                <img src={mediaUrl(product.primary_image)} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-surface-200 object-cover" />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-surface-200 bg-surface-50 text-brand">
                  <Sprout className="h-5 w-5" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <p className="font-medium text-surface-900">{product.name}</p>
                <div className="flex flex-wrap gap-2">
                  {variants.map((variant) => {
                    const added = chosen.has(variant.id);
                    return (
                      <ButtonCommon
                        key={variant.id}
                        type="button"
                        size="sm"
                        variant={added ? "secondary" : "outline"}
                        disabled={added}
                        onClick={() => onPick(product, variant)}
                      >
                        {variant.size_display} · {added ? T.PICKER_ADDED : T.PICKER_ADD}
                      </ButtonCommon>
                    );
                  })}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
