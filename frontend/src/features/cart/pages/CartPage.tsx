import React from "react";
import { ArrowRight, Minus, Plus, ShoppingBag, Sprout, Trash2 } from "lucide-react";
import {
  BadgeCommon,
  ButtonCommon,
  EmptyState,
  LinkCommon,
  LoadingOverlay,
} from "@/components/common";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { APP_ROUTES, LABELS } from "@/constants";
import { formatCurrencyVND } from "@/utils/formatCurrency";
import { MAX_CART_QUANTITY, useCartStore } from "../cartStore";
import { canBuyCartLine, useCartQuote } from "../hooks/useCartQuote";
import { mediaUrl } from "@/utils/mediaUrl";

export const CartPage: React.FC = () => {
  const { items, data: quote, isLoading, isError, isFetching, refetch } = useCartQuote();
  const setQuantity = useCartStore((state) => state.setQuantity);
  const removeItem = useCartStore((state) => state.removeItem);

  const totalCount =
    quote?.items.reduce((sum, item) => sum + item.quantity, 0) ??
    items.reduce((sum, item) => sum + item.quantity, 0);
  const canProceedCheckout = Boolean(quote && !isError && quote.items.every(canBuyCartLine));

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-surface-200 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-surface-900">
            {LABELS.cart.TITLE}
          </h1>
          <p className="text-xs text-surface-500 mt-1">{LABELS.cart.DESCRIPTION}</p>
        </div>
        {totalCount > 0 && (
          <BadgeCommon variant="info" size="md">
            {LABELS.cart.TOTAL_ITEMS(totalCount)}
          </BadgeCommon>
        )}
      </div>

      {items.length === 0 && (
        <EmptyState
          icon={<ShoppingBag className="w-6 h-6 text-surface-400" />}
          title={LABELS.cart.EMPTY_TITLE}
          description={LABELS.cart.EMPTY_DESCRIPTION}
          action={
            <LinkCommon to={APP_ROUTES.CATALOG} variant="primary" size="sm">
              {LABELS.cart.EXPLORE}
              <ArrowRight className="w-3.5 h-3.5" />
            </LinkCommon>
          }
        />
      )}

      {isLoading && <LoadingOverlay />}

      {isError && (
        <div
          className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-3 text-sm text-red-700"
          role="alert"
        >
          <p>{LABELS.cart.LOAD_ERROR}</p>
          <ButtonCommon size="sm" onClick={() => void refetch()} isLoading={isFetching}>
            {LABELS.cart.RETRY}
          </ButtonCommon>
        </div>
      )}

      {quote && quote.items.length > 0 && (
        <div className="grid items-start gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            <ul className="divide-y divide-surface-200 rounded-xl border border-surface-200 bg-white overflow-hidden">
              {quote.items.map((item) => {
                const plantLabel = item.name ?? LABELS.cart.DEFAULT_PLANT_NAME;
                const isBuyable = canBuyCartLine(item);
                const maxStock = Math.min(item.available_quantity, MAX_CART_QUANTITY);

                return (
                  <li key={item.plant_detail} className="p-4 sm:p-5">
                    <div className="flex flex-col sm:flex-row gap-4">
                      {/* Plant Image */}
                      <div className="w-24 h-24 shrink-0 rounded-xl border border-surface-200 bg-surface-50 overflow-hidden flex items-center justify-center">
                        {item.primary_image ? (
                          <img
                            src={mediaUrl(item.primary_image)}
                            alt={plantLabel}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <Sprout className="w-8 h-8 text-surface-300" />
                        )}
                      </div>

                      {/* Plant Info & Controls */}
                      <div className="min-w-0 flex-1 flex flex-col justify-between gap-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1.5">
                            {item.category_name && (
                              <p className="text-[11px] font-medium uppercase tracking-wider text-brand-700">
                                {item.category_name}
                              </p>
                            )}
                            {item.slug ? (
                              <LinkCommon
                                className="block text-base font-semibold text-surface-900 hover:text-brand-700 hover:underline truncate"
                                to={`${APP_ROUTES.CATALOG}/${item.slug}`}
                              >
                                {item.name}
                              </LinkCommon>
                            ) : (
                              <p className="text-base font-semibold text-surface-500">
                                {LABELS.cart.ITEM_UNAVAILABLE}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-2">
                              {item.size && (
                                <BadgeCommon variant="neutral" size="sm">
                                  {LABELS.cart.SIZE_LABEL}: {item.size}
                                </BadgeCommon>
                              )}
                              {item.sku && (
                                <BadgeCommon variant="neutral" size="sm">
                                  {LABELS.cart.SKU_LABEL}: {item.sku}
                                </BadgeCommon>
                              )}
                            </div>

                            {!isBuyable && item.slug && (
                              <p className="text-xs font-medium text-red-600">
                                {item.available_quantity > 0
                                  ? LABELS.cart.ONLY_LEFT(item.available_quantity)
                                  : LABELS.cart.OUT_OF_STOCK}
                              </p>
                            )}
                          </div>

                          <div className="text-left sm:text-right shrink-0">
                            {item.unit_price !== null && (
                              <p className="text-xs text-surface-500">
                                {LABELS.cart.UNIT_PRICE_LABEL}:{" "}
                                <span className="font-medium text-surface-700">
                                  {formatCurrencyVND(Number(item.unit_price))}
                                </span>
                              </p>
                            )}
                            <p className="text-base font-bold text-brand-700 mt-0.5">
                              {formatCurrencyVND(Number(item.line_total))}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-surface-100">
                          <div className="inline-flex items-center rounded-lg border border-surface-200 bg-surface-50">
                            <ButtonCommon
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 px-0 rounded-r-none"
                              aria-label={LABELS.cart.DECREASE_QTY(plantLabel)}
                              disabled={item.quantity <= 1}
                              onClick={() => setQuantity(item.plant_detail, item.quantity - 1)}
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </ButtonCommon>
                            <span className="w-10 text-center text-sm font-semibold text-surface-900">
                              {item.quantity}
                            </span>
                            <ButtonCommon
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 px-0 rounded-l-none"
                              aria-label={LABELS.cart.INCREASE_QTY(plantLabel)}
                              disabled={item.quantity >= maxStock}
                              onClick={() => setQuantity(item.plant_detail, item.quantity + 1)}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </ButtonCommon>
                          </div>

                          <ButtonCommon
                            variant="ghost"
                            size="sm"
                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                            aria-label={LABELS.cart.REMOVE_ITEM(plantLabel)}
                            onClick={() => removeItem(item.plant_detail)}
                          >
                            <Trash2 className="w-4 h-4" />
                            {LABELS.cart.REMOVE}
                          </ButtonCommon>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <Card className="lg:sticky lg:top-24">
            <CardHeader>
              <CardTitle>{LABELS.cart.SUMMARY_TITLE}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <ul className="max-h-80 space-y-3 overflow-y-auto" aria-label={LABELS.cart.SUMMARY_ITEMS}>
                {quote.items.map((item) => (
                  <li key={item.plant_detail} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-medium text-surface-900">
                        {item.name ?? LABELS.cart.ITEM_UNAVAILABLE}
                      </p>
                      {item.size && (
                        <p className="text-xs text-surface-500">
                          {LABELS.cart.SIZE_LABEL}: {item.size}
                        </p>
                      )}
                      {item.unit_price !== null && (
                        <p className="text-xs text-surface-500">
                          {formatCurrencyVND(Number(item.unit_price))} × {item.quantity}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 font-semibold text-surface-900">
                      {formatCurrencyVND(Number(item.line_total))}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between gap-3 border-t border-surface-200 pt-3">
                <span className="font-medium text-surface-900">
                  {LABELS.cart.SUMMARY_TOTAL}
                  <span className="block text-xs font-normal text-surface-500">
                    {LABELS.cart.TOTAL_ITEMS(totalCount)}
                  </span>
                </span>
                <span className="shrink-0 text-lg font-bold text-brand-700">
                  {formatCurrencyVND(Number(quote.subtotal))}
                </span>
              </div>
              <p className="text-xs text-surface-500">{LABELS.cart.SHIPPING_NOTE}</p>

              {!canProceedCheckout && (
                <p className="text-xs font-medium text-red-600">
                  {LABELS.cart.FIX_STOCK_WARNING}
                </p>
              )}

              <div className="space-y-2 pt-1">
                {canProceedCheckout && (
                  <LinkCommon
                    to={APP_ROUTES.CHECKOUT}
                    variant="primary"
                    className="w-full justify-center"
                  >
                    {LABELS.cart.CHECKOUT}
                    <ArrowRight className="w-4 h-4" />
                  </LinkCommon>
                )}
                <LinkCommon
                  to={APP_ROUTES.CATALOG}
                  variant="outline"
                  className="w-full justify-center"
                >
                  {LABELS.cart.CONTINUE_SHOPPING}
                </LinkCommon>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};
