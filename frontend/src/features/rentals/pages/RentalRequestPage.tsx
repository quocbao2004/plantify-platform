import { useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { Controller, useForm } from "react-hook-form";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AddressAutocompleteCommon } from "@/components/common/AddressAutocompleteCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import {
  DeliveryAddressModeCommon,
  type DeliveryAddressMode,
} from "@/components/common/DeliveryAddressModeCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { LinkCommon } from "@/components/common/LinkCommon";
import { LoadingOverlay } from "@/components/common/LoadingOverlay";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { findHcmcWardByFullAddress, searchHcmcWards } from "@/constants/hcmcLocations";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { VIETNAM_PHONE_PATTERN } from "@/constants/validation";
import { authApi } from "@/features/auth/api/authApi";
import { useProductDetail } from "@/features/catalog/hooks/useProductDetail";
import type { Product, ProductVariant } from "@/features/catalog/types";
import { useAuthStore } from "@/stores/authStore";
import type { User } from "@/types";
import { formatCurrencyVND, formatDateOnly, todayInputValue } from "@/utils";
import { getApiErrorMessage, getApiFieldErrors } from "@/utils/apiError";
import { rentalsApi } from "../api/rentalsApi";
import { ContractFrame } from "../components/ContractFrame";
import { RentalQuoteSummary } from "../components/RentalQuoteSummary";
import {
  RentalLinesEditor,
  isValidLineQuantity,
  lineFrom,
  type RentalLine,
} from "../components/RentalLinesEditor";
import {
  CUSTOMER_TYPE_OPTIONS,
  MAX_RENTAL_MONTHS,
  MIN_RENTAL_DAYS,
  PAYMENT_PLAN_OPTIONS,
  RENTAL_MAX_LEAD_DAYS,
  RENTAL_MIN_LEAD_DAYS,
  RENTAL_ORDERS_PATH,
  TAX_CODE_PATTERN,
} from "../constants";
import type {
  RentalCustomerType,
  RentalPaymentPlan,
  RentalRequestPayload,
  RentalRequestPreview,
} from "../types";
import { isValidCitizenId } from "../utils/citizenId";
import { addDays, rentalEndDate } from "../utils/rentalPeriod";

const T = LABELS.rentals;

const requiredLabel = (label: string) => (
  <>{label} <span className="text-red-600" aria-hidden="true">*</span></>
);

interface RentalFormValues {
  start_date: string;
  end_date: string;
  payment_plan: RentalPaymentPlan;
  customer_type: RentalCustomerType;
  lessee_name: string;
  id_number: string;
  representative: string;
  position: string;
  email: string;
  recipient_name: string;
  recipient_phone: string;
  ward_address: string;
  street_address: string;
  notes: string;
}

const SERVER_FIELDS = [
  "start_date",
  "end_date",
  "lessee_name",
  "id_number",
  "representative",
  "email",
  "recipient_name",
  "recipient_phone",
] as const;

const daysFromToday = (days: number) => addDays(todayInputValue(), days);

/** Ngày kết thúc sớm nhất, cũng là giá trị mặc định. */
const earliestEndDate = (start: string) => addDays(start, MIN_RENTAL_DAYS - 1);

const trim = (value: string) => value.trim();

export function RentalRequestPage() {
  const [params] = useSearchParams();
  const product = useProductDetail(params.get("plant") ?? "");
  const storedUser = useAuthStore((state) => state.user);
  const profile = useQuery({
    queryKey: ["checkout-profile", storedUser?.id],
    queryFn: authApi.getMe,
    staleTime: 0,
    meta: { silentError: true },
  });
  const user = profile.data ?? storedUser;

  if (product.isLoading || profile.isLoading || (profile.isFetching && !profile.isFetchedAfterMount)) {
    return <LoadingOverlay />;
  }

  const variant = product.data?.variants?.find((item) => item.id === params.get("variant"));
  if (!product.data || !variant?.can_rent || !variant.is_active || !user) {
    return (
      <div className="space-y-4 py-12 text-center">
        <h1 className="text-lg font-semibold text-surface-900">{T.UNAVAILABLE}</h1>
        <LinkCommon to="/catalog" variant="outline" size="sm">
          {T.CTA}
        </LinkCommon>
      </div>
    );
  }
  return <RentalRequestForm key={user.id} product={product.data} variant={variant} user={user} />;
}

interface RentalRequestFormProps {
  product: Product;
  variant: ProductVariant;
  user: User;
}

function RentalRequestForm({ product, variant, user }: RentalRequestFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const profileWard = (user.ward_address ?? "").trim();
  const profileStreet = (user.street_address ?? "").trim();
  const matchedProfileWard = useMemo(
    () => (profileWard ? findHcmcWardByFullAddress(profileWard) : undefined),
    [profileWard],
  );
  const hasProfileAddress = Boolean(matchedProfileWard && profileStreet);
  const [addressMode, setAddressMode] = useState<DeliveryAddressMode>(
    hasProfileAddress ? "default" : "other",
  );
  // Cây khách vào từ trang chi tiết đứng đầu; khách thêm loại khác bằng nút "Thêm cây khác".
  const [lines, setLines] = useState<RentalLine[]>(() => [lineFrom(product, variant)]);
  const [contract, setContract] = useState<{
    payload: RentalRequestPayload;
    preview: RentalRequestPreview;
  }>();

  const {
    control,
    register,
    handleSubmit,
    setError,
    clearErrors,
    setValue,
    watch,
    formState: { dirtyFields, errors },
  } = useForm<RentalFormValues>({
    defaultValues: {
      start_date: daysFromToday(RENTAL_MIN_LEAD_DAYS),
      end_date: earliestEndDate(daysFromToday(RENTAL_MIN_LEAD_DAYS)),
      payment_plan: "MONTHLY",
      customer_type: "PERSON",
      lessee_name: user.full_name ?? "",
      id_number: user.id_card?.trim() ?? "",
      representative: "",
      position: "",
      email: user.email,
      recipient_name: user.full_name ?? "",
      recipient_phone: user.phone_number ?? "",
      ward_address: matchedProfileWard?.fullAddress ?? "",
      street_address: profileStreet,
      notes: "",
    },
  });

  const handleAddressModeChange = (nextMode: DeliveryAddressMode) => {
    setAddressMode(nextMode);
    if (nextMode === "default" && matchedProfileWard) {
      setValue("ward_address", matchedProfileWard.fullAddress, { shouldValidate: true });
      setValue("street_address", profileStreet, { shouldValidate: true });
    } else {
      setValue("ward_address", "");
      setValue("street_address", "");
    }
    clearErrors(["ward_address", "street_address"]);
  };

  const [startDate, endDate, paymentPlan, customerType, wardQuery] = watch([
    "start_date",
    "end_date",
    "payment_plan",
    "customer_type",
    "ward_address",
  ]);
  const isCompany = customerType === "COMPANY";
  const validQuantity = lines.length > 0 && lines.every((line) => isValidLineQuantity(line.quantity));
  const validStart =
    startDate >= daysFromToday(RENTAL_MIN_LEAD_DAYS) &&
    startDate <= daysFromToday(RENTAL_MAX_LEAD_DAYS);
  // Chưa có ngày bắt đầu hợp lệ thì chưa có giới hạn cho ngày kết thúc.
  const minEndDate = validStart ? earliestEndDate(startDate) : undefined;
  const maxEndDate = validStart ? rentalEndDate(startDate, MAX_RENTAL_MONTHS) : undefined;
  const endDateError =
    minEndDate && maxEndDate && (endDate < minEndDate || endDate > maxEndDate)
      ? T.END_DATE_INVALID(formatDateOnly(minEndDate), formatDateOnly(maxEndDate))
      : undefined;
  const deliveryDistrict = findHcmcWardByFullAddress(wardQuery)?.district ?? "";
  const validTerms = validQuantity && validStart && !endDateError;
  const terms = {
    items: lines.map((line) => ({ plant_detail: line.variantId, quantity: Number(line.quantity) })),
    start_date: startDate,
    end_date: endDate,
    payment_plan: paymentPlan,
    delivery_district: deliveryDistrict,
  };

  const quote = useQuery({
    queryKey: ["rental-quote", terms],
    queryFn: ({ signal }) => rentalsApi.quote(terms, signal),
    enabled: validTerms,
    placeholderData: keepPreviousData,
    staleTime: 0,
    retry: false,
    meta: { silentError: true },
  });
  const quoteReady = validTerms && quote.isSuccess && !quote.isFetching;

  const wardOptions = useMemo(
    () => searchHcmcWards(wardQuery).map((ward) => ({ id: ward.id, label: ward.fullAddress })),
    [wardQuery],
  );

  const preview = useMutation({
    mutationFn: rentalsApi.preview,
    onSuccess: (data, payload) => {
      setContract({ payload, preview: data });
      window.scrollTo({ top: 0 });
    },
    onError: (error) => {
      const fields = getApiFieldErrors(error);
      for (const name of SERVER_FIELDS) {
        if (fields[name]) setError(name, { message: fields[name] });
      }
      void quote.refetch();
    },
    meta: { errorMessage: MESSAGES.RENTAL_PREVIEW_ERROR },
  });

  const submit = useMutation({
    mutationFn: rentalsApi.submit,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["user-rentals"] });
      navigate(RENTAL_ORDERS_PATH, { replace: true });
    },
    onError: (error) => {
      // Giá hoặc số cây vừa đổi: quay lại để khách xem báo giá mới.
      if (isAxiosError(error) && error.response?.status === 409) {
        setContract(undefined);
        void quote.refetch();
      }
    },
    meta: {
      successMessage: MESSAGES.RENTAL_REQUEST_SENT,
      errorMessage: MESSAGES.RENTAL_REQUEST_ERROR,
    },
  });

  const openContract = (values: RentalFormValues) => {
    const ward = findHcmcWardByFullAddress(values.ward_address);
    if (!ward || !quoteReady) return;
    preview.mutate({
      ...terms,
      customer_type: values.customer_type,
      lessee_name: values.lessee_name,
      id_number: values.id_number,
      representative: isCompany ? values.representative : "",
      position: isCompany ? values.position : "",
      email: values.email,
      recipient_name: isCompany ? values.recipient_name : values.lessee_name,
      recipient_phone: values.recipient_phone,
      delivery_address: `${values.street_address}, ${ward.fullAddress}`,
      delivery_district: ward.district,
      notes: values.notes.trim(),
    });
  };

  const sendRequest = () => {
    if (!contract) return;
    submit.mutate({
      ...contract.payload,
      total_rental_amount: contract.preview.total_rental_amount,
      deposit_amount: contract.preview.deposit_amount,
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2 border-b border-surface-200 pb-4">
        <LinkCommon
          to={`/catalog/${product.slug}?variant=${variant.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-surface-500 hover:text-surface-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {T.BACK_TO_PLANT}
        </LinkCommon>
        <h1 className="text-2xl font-bold text-surface-900">
          {contract ? T.STEP_CONTRACT : T.STEP_FORM}
        </h1>
        <p className="text-sm text-surface-500">
          {contract ? T.STEP_CONTRACT_DESCRIPTION : T.STEP_FORM_DESCRIPTION}
        </p>
      </div>

      {contract && (
        <div className="space-y-4">
          <ContractFrame contractDocument={contract.preview} />
          <div className="flex justify-end gap-2 border-t border-surface-200 pt-4">
            <ButtonCommon
              variant="outline"
              disabled={submit.isPending}
              onClick={() => setContract(undefined)}
            >
              {T.BACK_TO_FORM}
            </ButtonCommon>
            <ButtonCommon isLoading={submit.isPending} onClick={sendRequest}>
              {T.SUBMIT}
            </ButtonCommon>
          </div>
        </div>
      )}

      {/* Vẫn giữ form khi xem hợp đồng để khách quay lại sửa mà không mất dữ liệu. */}
      <FormCommon
        noValidate
        onSubmit={handleSubmit(openContract)}
        className={contract ? "hidden" : "grid items-start gap-6 lg:grid-cols-3"}
      >
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{T.SECTION_PLANT}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <RentalLinesEditor
                lines={lines}
                onChange={setLines}
                quoteItems={validTerms ? quote.data?.items : undefined}
              />
              <div className="grid gap-4 border-t border-surface-100 pt-4 sm:grid-cols-2">
                <TextFieldCommon
                  label={requiredLabel(T.START_DATE)}
                  type="date"
                  min={daysFromToday(RENTAL_MIN_LEAD_DAYS)}
                  max={daysFromToday(RENTAL_MAX_LEAD_DAYS)}
                  required
                  helperText={T.START_DATE_HELPER(RENTAL_MIN_LEAD_DAYS)}
                  error={
                    validStart
                      ? errors.start_date?.message
                      : T.START_DATE_INVALID(RENTAL_MIN_LEAD_DAYS, RENTAL_MAX_LEAD_DAYS)
                  }
                  {...register("start_date", {
                    validate: () => validStart,
                    // Khách chưa tự chọn ngày kết thúc thì ngày này chạy theo ngày bắt đầu.
                    onChange: (event) => {
                      if (event.target.value && !dirtyFields.end_date) {
                        setValue("end_date", earliestEndDate(event.target.value));
                      }
                    },
                  })}
                />
                <TextFieldCommon
                  label={requiredLabel(T.END_DATE)}
                  type="date"
                  min={minEndDate}
                  max={maxEndDate}
                  required
                  helperText={T.END_DATE_HELPER(MIN_RENTAL_DAYS)}
                  error={endDateError ?? errors.end_date?.message}
                  {...register("end_date", { validate: () => !endDateError })}
                />
                <SelectCommon
                  label={requiredLabel(T.PAYMENT_PLAN)}
                  required
                  options={PAYMENT_PLAN_OPTIONS}
                  helperText={T.PAYMENT_PLAN_HELPER}
                  {...register("payment_plan")}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{T.SECTION_LESSEE}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <SelectCommon
                label={requiredLabel(T.CUSTOMER_TYPE)}
                required
                options={CUSTOMER_TYPE_OPTIONS}
                {...register("customer_type", {
                  onChange: (event) => {
                    setValue("id_number", event.target.value === "PERSON" ? (user.id_card?.trim() ?? "") : "");
                    clearErrors("id_number");
                  },
                })}
              />
              <TextFieldCommon
                label={requiredLabel(isCompany ? T.COMPANY_NAME : T.PERSON_NAME)}
                required
                maxLength={255}
                error={errors.lessee_name?.message}
                {...register("lessee_name", { setValueAs: trim, required: T.NAME_REQUIRED })}
              />
              <TextFieldCommon
                label={requiredLabel(isCompany ? T.TAX_CODE : T.CITIZEN_ID)}
                required
                maxLength={20}
                helperText={T.ID_HELPER}
                error={errors.id_number?.message}
                {...register("id_number", {
                  setValueAs: (value: string) => value.replace(/\s/g, ""),
                  required: isCompany ? T.TAX_CODE_REQUIRED : T.CITIZEN_ID_REQUIRED,
                  validate: (value) =>
                    isCompany
                      ? TAX_CODE_PATTERN.test(value) || T.TAX_CODE_INVALID
                      : isValidCitizenId(value) || T.CITIZEN_ID_INVALID,
                })}
              />
              <TextFieldCommon
                label={requiredLabel(T.EMAIL)}
                type="email"
                required
                maxLength={254}
                error={errors.email?.message}
                {...register("email", {
                  setValueAs: trim,
                  required: T.EMAIL_REQUIRED,
                  pattern: { value: /^\S+@\S+\.\S+$/, message: T.EMAIL_INVALID },
                })}
              />
              {isCompany && (
                <>
                  <TextFieldCommon
                    label={requiredLabel(T.REPRESENTATIVE)}
                    required
                    maxLength={255}
                    error={errors.representative?.message}
                    {...register("representative", {
                      setValueAs: trim,
                      validate: (value, form) =>
                        form.customer_type !== "COMPANY" ||
                        Boolean(value) ||
                        T.REPRESENTATIVE_REQUIRED,
                    })}
                  />
                  <TextFieldCommon
                    label={T.POSITION}
                    maxLength={100}
                    {...register("position", { setValueAs: trim })}
                  />
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{T.SECTION_DELIVERY}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                {isCompany && (
                  <TextFieldCommon
                    label={requiredLabel(T.RECIPIENT_NAME)}
                    required
                    maxLength={255}
                    error={errors.recipient_name?.message}
                    {...register("recipient_name", {
                      setValueAs: trim,
                      validate: (value, form) =>
                        form.customer_type !== "COMPANY" ||
                        Boolean(value) ||
                        LABELS.checkout.RECIPIENT_NAME_REQUIRED,
                    })}
                  />
                )}
                <TextFieldCommon
                  label={requiredLabel(T.PHONE)}
                  type="tel"
                  required
                  maxLength={20}
                  error={errors.recipient_phone?.message}
                  {...register("recipient_phone", {
                    setValueAs: trim,
                    required: T.PHONE_REQUIRED,
                    pattern: {
                      value: VIETNAM_PHONE_PATTERN,
                      message: LABELS.checkout.RECIPIENT_PHONE_INVALID,
                    },
                  })}
                />
              </div>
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
                    name="ward_address"
                    control={control}
                    rules={{
                      validate: (value) =>
                        Boolean(findHcmcWardByFullAddress(value)) ||
                        (value.trim()
                          ? LABELS.checkout.SHIPPING_ADDRESS_INVALID_HCMC
                          : T.WARD_REQUIRED),
                    }}
                    render={({ field }) => (
                      <AddressAutocompleteCommon
                        label={requiredLabel(LABELS.checkout.SHIPPING_ADDRESS_LABEL)}
                        value={field.value}
                        options={wardOptions}
                        selectedId={findHcmcWardByFullAddress(field.value)?.id}
                        placeholder={LABELS.checkout.SHIPPING_ADDRESS_PLACEHOLDER}
                        noResultsText={LABELS.checkout.SHIPPING_ADDRESS_NO_RESULTS}
                        clearLabel={LABELS.checkout.SHIPPING_ADDRESS_CLEAR}
                        required
                        maxLength={200}
                        error={errors.ward_address?.message}
                        onChange={field.onChange}
                        onSelectOption={(option) => field.onChange(option.label)}
                      />
                    )}
                  />
                  <TextFieldCommon
                    label={requiredLabel(LABELS.checkout.STREET_ADDRESS_LABEL)}
                    placeholder={LABELS.checkout.STREET_ADDRESS_PLACEHOLDER}
                    required
                    maxLength={250}
                    error={errors.street_address?.message}
                    {...register("street_address", {
                      setValueAs: trim,
                      required: LABELS.checkout.STREET_ADDRESS_REQUIRED,
                    })}
                  />
                </>
              )}
              {deliveryDistrict && validTerms && !quote.isError && (
                <p
                  aria-live="polite"
                  className="flex justify-between gap-3 rounded-lg bg-surface-50 px-4 py-3 text-sm text-surface-600"
                >
                  <span>{T.DELIVERY_FEE_TO(deliveryDistrict)}</span>
                  <span className="shrink-0 font-semibold text-surface-900">
                    {!quoteReady
                      ? T.DELIVERY_FEE_LOADING
                      : Number(quote.data.delivery_fee)
                        ? formatCurrencyVND(Number(quote.data.delivery_fee))
                        : T.FREE}
                  </span>
                </p>
              )}
              <TextFieldCommon label={T.NOTES} maxLength={1000} {...register("notes")} />
            </CardContent>
          </Card>
        </div>

        <Card className="lg:sticky lg:top-24">
          <CardHeader>
            <CardTitle>{T.SUMMARY}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {!validTerms ? (
              <p className="text-surface-500">{T.SUMMARY_INCOMPLETE}</p>
            ) : quote.isError ? (
              <div role="alert" className="space-y-2 text-red-700">
                <p>{getApiErrorMessage(quote.error)}</p>
                <ButtonCommon
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void quote.refetch()}
                >
                  {LABELS.orders.RETRY}
                </ButtonCommon>
              </div>
            ) : quote.data ? (
              <RentalQuoteSummary
                quote={quote.data}
                isUpdating={quote.isFetching}
                hasAddress={Boolean(deliveryDistrict)}
              />
            ) : (
              <p className="text-surface-500">{LABELS.common.LOADING_DATA}</p>
            )}
            <ButtonCommon
              type="submit"
              className="w-full"
              disabled={!quoteReady}
              isLoading={preview.isPending}
            >
              {T.PREVIEW_CONTRACT}
            </ButtonCommon>
            <p className="text-xs text-surface-500">{T.PAYMENT_NOTE}</p>
          </CardContent>
        </Card>
      </FormCommon>
    </div>
  );
}
