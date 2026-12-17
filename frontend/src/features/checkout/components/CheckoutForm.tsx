import { useEffect, useMemo, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { Controller, useForm } from "react-hook-form";
import { AddressAutocompleteCommon } from "@/components/common/AddressAutocompleteCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import {
  DeliveryAddressModeCommon,
  type DeliveryAddressMode,
} from "@/components/common/DeliveryAddressModeCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import {
  findHcmcWardByFullAddress,
  searchHcmcWards,
} from "@/constants/hcmcLocations";
import { LABELS } from "@/constants/labels";
import { VIETNAM_PHONE_PATTERN } from "@/constants/validation";
import { useCartStore } from "@/features/cart/cartStore";
import { canBuyCartLine } from "@/features/cart/hooks/useCartQuote";
import type { CartQuote } from "@/features/cart/types";
import { orderApi } from "@/features/orders/api/orderApi";
import type { Order } from "@/features/orders/types";
import type { User } from "@/types";
import { getApiErrorMessage, getApiFieldErrors } from "@/utils/apiError";
import { formatCurrencyVND } from "@/utils/formatCurrency";
import type { DeliveryDetails } from "../types";

interface CheckoutFormProps {
  user: User;
  quote: CartQuote;
  quoteReady: boolean;
  onRefreshQuote: () => Promise<unknown>;
  onDistrictChange?: (district: string) => void;
  onSuccess: (order: Order, checkoutKey: string) => void;
}

export function CheckoutForm({
  user,
  quote,
  quoteReady,
  onRefreshQuote,
  onDistrictChange,
  onSuccess,
}: CheckoutFormProps) {
  const inFlight = useRef(false);
  const profileWard = (user.ward_address ?? "").trim();
  const profileStreet = (user.street_address ?? "").trim();
  const matchedProfileWard = useMemo(
    () => (profileWard ? findHcmcWardByFullAddress(profileWard) : undefined),
    [profileWard]
  );
  const hasProfileAddress = Boolean(matchedProfileWard && profileStreet);

  const [addressMode, setAddressMode] = useState<DeliveryAddressMode>(
    hasProfileAddress ? "default" : "other"
  );
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "VNPAY">(
    quote.vnpay_enabled ? "VNPAY" : "CASH"
  );
  const [selectedOptionId, setSelectedOptionId] = useState<string>(
    hasProfileAddress && matchedProfileWard ? matchedProfileWard.id : ""
  );
  const [selectedDistrict, setSelectedDistrict] = useState<string>(
    hasProfileAddress && matchedProfileWard ? matchedProfileWard.district : ""
  );

  useEffect(() => {
    if (hasProfileAddress && matchedProfileWard) {
      onDistrictChange?.(matchedProfileWard.district);
    }
    // Only sync initial default district on mount / when profile address becomes available.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasProfileAddress, matchedProfileWard?.district]);

  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<DeliveryDetails>({
    defaultValues: {
      recipient_name: user.full_name ?? "",
      recipient_phone: user.phone_number ?? "",
      street_address: hasProfileAddress ? profileStreet : "",
      shipping_address:
        hasProfileAddress && matchedProfileWard ? matchedProfileWard.fullAddress : "",
      notes: "",
    },
  });

  const handleAddressModeChange = (nextMode: DeliveryAddressMode) => {
    setAddressMode(nextMode);
    if (nextMode === "default" && matchedProfileWard) {
      setValue("shipping_address", matchedProfileWard.fullAddress, {
        shouldValidate: true,
      });
      setValue("street_address", profileStreet, { shouldValidate: true });
      setSelectedOptionId(matchedProfileWard.id);
      setSelectedDistrict(matchedProfileWard.district);
      onDistrictChange?.(matchedProfileWard.district);
    } else {
      setValue("shipping_address", "");
      setValue("street_address", "");
      setSelectedOptionId("");
      setSelectedDistrict("");
      onDistrictChange?.("");
    }
    clearErrors(["shipping_address", "street_address"]);
  };

  const addressQuery = watch("shipping_address");

  const autocompleteOptions = useMemo(
    () =>
      searchHcmcWards(addressQuery).map((item) => ({
        id: item.id,
        label: item.fullAddress,
      })),
    [addressQuery]
  );

  const canOrder = quote.items.every(canBuyCartLine);
  const canUsePaymentMethod = paymentMethod === "CASH" || quote.vnpay_enabled;

  const submit = async (delivery: DeliveryDetails) => {
    if (inFlight.current || !canOrder || !quoteReady || !canUsePaymentMethod) {
      return;
    }
    const matchedWard = findHcmcWardByFullAddress(delivery.shipping_address);
    if (!matchedWard) {
      setError("shipping_address", {
        message: LABELS.checkout.SHIPPING_ADDRESS_INVALID_HCMC,
      });
      return;
    }

    inFlight.current = true;
    clearErrors("root");
    try {
      const checkoutKey = useCartStore.getState().beginCheckout(user.id);
      const { street_address, ...restDelivery } = delivery;
      const fullShippingAddress = `${street_address.trim()}, ${matchedWard.fullAddress}`;
      const order = await orderApi.checkout({
        ...restDelivery,
        street_address: street_address.trim(),
        shipping_address: fullShippingAddress,
        shipping_district: selectedDistrict || matchedWard.district,
        checkout_key: checkoutKey,
        payment_method: paymentMethod,
        shipping_fee: quote.shipping_fee,
        items: quote.items.map((item) => ({
          plant_detail: item.plant_detail,
          quantity: item.quantity,
          unit_price: item.unit_price ?? "0",
        })),
      });
      onSuccess(order, checkoutKey);
    } catch (error) {
      const fieldErrors = getApiFieldErrors(error);
      for (const name of [
        "recipient_name",
        "recipient_phone",
        "shipping_address",
        "notes",
      ] as const) {
        if (fieldErrors[name]) setError(name, { message: fieldErrors[name] });
      }
      setError("root", { message: getApiErrorMessage(error) });
      if (isAxiosError(error) && error.response?.status === 409) {
        await onRefreshQuote();
      }
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <FormCommon
      noValidate
      onSubmit={handleSubmit(submit)}
      className="grid items-start gap-6 lg:grid-cols-3"
    >
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{LABELS.checkout.RECIPIENT_TITLE}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <TextFieldCommon
            label={LABELS.checkout.RECIPIENT_NAME_LABEL}
            autoComplete="shipping name"
            required
            maxLength={255}
            error={errors.recipient_name?.message}
            {...register("recipient_name", {
              setValueAs: (value: string) => value.trim(),
              required: LABELS.checkout.RECIPIENT_NAME_REQUIRED,
            })}
          />
          <TextFieldCommon
            label={LABELS.checkout.RECIPIENT_PHONE_LABEL}
            type="tel"
            autoComplete="shipping tel"
            required
            maxLength={20}
            error={errors.recipient_phone?.message}
            {...register("recipient_phone", {
              setValueAs: (value: string) => value.trim(),
              required: LABELS.checkout.RECIPIENT_PHONE_REQUIRED,
              pattern: {
                value: VIETNAM_PHONE_PATTERN,
                message: LABELS.checkout.RECIPIENT_PHONE_INVALID,
              },
            })}
          />

          {hasProfileAddress && matchedProfileWard && (
            <DeliveryAddressModeCommon
              mode={addressMode}
              defaultAddressText={`${profileStreet}, ${matchedProfileWard.fullAddress}`}
              onChangeMode={handleAddressModeChange}
            />
          )}

          {(!hasProfileAddress || addressMode === "other") && (
            <>
              <Controller
                name="shipping_address"
                control={control}
                rules={{
                  validate: (value: string) => {
                    const trimmed = value.trim();
                    if (!trimmed) {
                      return LABELS.checkout.SHIPPING_ADDRESS_REQUIRED;
                    }
                    if (!findHcmcWardByFullAddress(trimmed)) {
                      return LABELS.checkout.SHIPPING_ADDRESS_INVALID_HCMC;
                    }
                    return true;
                  },
                }}
                render={({ field }) => (
                  <AddressAutocompleteCommon
                    label={LABELS.checkout.SHIPPING_ADDRESS_LABEL}
                    value={field.value}
                    options={autocompleteOptions}
                    selectedId={selectedOptionId}
                    placeholder={LABELS.checkout.SHIPPING_ADDRESS_PLACEHOLDER}
                    helperText={LABELS.checkout.SHIPPING_ADDRESS_HELPER}
                    noResultsText={LABELS.checkout.SHIPPING_ADDRESS_NO_RESULTS}
                    clearLabel={LABELS.checkout.SHIPPING_ADDRESS_CLEAR}
                    required
                    maxLength={500}
                    error={errors.shipping_address?.message}
                    onChange={(nextValue) => {
                      field.onChange(nextValue);
                      const matched = findHcmcWardByFullAddress(nextValue);
                      if (matched) {
                        setSelectedOptionId(matched.id);
                        setSelectedDistrict(matched.district);
                        onDistrictChange?.(matched.district);
                      } else if (selectedOptionId || selectedDistrict) {
                        setSelectedOptionId("");
                        setSelectedDistrict("");
                        onDistrictChange?.("");
                      }
                    }}
                    onSelectOption={(option) => {
                      field.onChange(option.label);
                      const matched = findHcmcWardByFullAddress(option.label);
                      setSelectedOptionId(option.id);
                      const nextDistrict = matched?.district ?? "";
                      setSelectedDistrict(nextDistrict);
                      onDistrictChange?.(nextDistrict);
                      clearErrors("shipping_address");
                    }}
                    onClear={() => {
                      setSelectedOptionId("");
                      setSelectedDistrict("");
                      onDistrictChange?.("");
                    }}
                  />
                )}
              />

              <TextFieldCommon
                label={LABELS.checkout.STREET_ADDRESS_LABEL}
                placeholder={LABELS.checkout.STREET_ADDRESS_PLACEHOLDER}
                autoComplete="shipping street-address"
                required
                maxLength={250}
                error={errors.street_address?.message}
                {...register("street_address", {
                  setValueAs: (value: string) => value.trim(),
                  required: LABELS.checkout.STREET_ADDRESS_REQUIRED,
                })}
              />
            </>
          )}

          <TextFieldCommon
            label={LABELS.checkout.NOTES_LABEL}
            maxLength={1000}
            error={errors.notes?.message}
            {...register("notes")}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{LABELS.checkout.SUMMARY}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <ul className="space-y-2">
            {quote.items.map((item) => (
              <li key={item.plant_detail} className="flex justify-between gap-3">
                <span>
                  {item.name ?? LABELS.checkout.ITEM_UNAVAILABLE}
                  {item.size && ` (${item.size})`} × {item.quantity}
                </span>
                <span className="shrink-0">
                  {formatCurrencyVND(Number(item.line_total))}
                </span>
              </li>
            ))}
          </ul>
          <dl className="space-y-2 border-y border-surface-200 py-3">
            <div className="flex justify-between gap-2">
              <dt>{LABELS.checkout.SUBTOTAL}</dt>
              <dd>{formatCurrencyVND(Number(quote.subtotal))}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>{LABELS.checkout.SHIPPING}</dt>
              <dd>{formatCurrencyVND(Number(quote.shipping_fee))}</dd>
            </div>
            <div className="flex justify-between gap-2 font-semibold">
              <dt>{LABELS.checkout.TOTAL}</dt>
              <dd>{formatCurrencyVND(Number(quote.total))}</dd>
            </div>
          </dl>
          <fieldset className="space-y-2" disabled={isSubmitting}>
            <legend className="font-semibold">
              {LABELS.checkout.PAYMENT_METHOD_TITLE}
            </legend>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="payment_method"
                checked={paymentMethod === "VNPAY"}
                disabled={!quote.vnpay_enabled}
                aria-describedby={
                  quote.vnpay_enabled ? undefined : "vnpay-unavailable"
                }
                onChange={() => setPaymentMethod("VNPAY")}
              />
              {LABELS.checkout.PAYMENT_VNPAY}
            </label>
            {!quote.vnpay_enabled && (
              <p
                id="vnpay-unavailable"
                className="pl-6 text-xs text-surface-600"
              >
                {LABELS.checkout.PAYMENT_VNPAY_UNAVAILABLE}
              </p>
            )}
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="payment_method"
                checked={paymentMethod === "CASH"}
                onChange={() => setPaymentMethod("CASH")}
              />
              {LABELS.checkout.PAYMENT_CASH}
            </label>
          </fieldset>
          {!canOrder && (
            <p role="alert" className="text-red-700">
              {LABELS.checkout.INSUFFICIENT_STOCK}
            </p>
          )}
          {errors.root?.message && (
            <p role="alert" className="text-red-700">
              {errors.root.message}
            </p>
          )}
          <ButtonCommon
            type="submit"
            className="w-full"
            isLoading={isSubmitting}
            disabled={!canOrder || !quoteReady || !canUsePaymentMethod}
          >
            {paymentMethod === "VNPAY"
              ? LABELS.checkout.PAYMENT_VNPAY
              : LABELS.checkout.SUBMIT_ORDER}
          </ButtonCommon>
        </CardContent>
      </Card>
    </FormCommon>
  );
}
