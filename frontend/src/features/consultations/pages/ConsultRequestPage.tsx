import React, { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { CheckCircle2, MessageCircle, ShieldCheck, Sprout, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import {
  ButtonCommon,
  FormCommon,
  LinkCommon,
  SelectCommon,
  TextFieldCommon,
  TextareaCommon,
} from "@/components/common";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { APP_ROUTES, LABELS, MESSAGES, VALIDATION_MESSAGES } from "@/constants";
import { VIETNAM_PHONE_PATTERN } from "@/constants/validation";
import { useProductDetail } from "@/features/catalog/hooks/useProductDetail";
import { useAuthStore } from "@/stores/authStore";
import { getApiErrorMessage, getApiFieldErrors } from "@/utils/apiError";
import { consultationsApi } from "../api/consultationsApi";
import {
  CONSULTATION_DEFAULT_TOPIC,
  CONSULTATION_LIGHT_OPTIONS,
  CONSULTATION_MIN_NOTES_LENGTH,
  CONSULTATION_MS_PER_SECOND,
  CONSULTATION_SPACE_OPTIONS,
  CONSULTATION_TOPIC_OPTIONS,
} from "../constants";
import type {
  ConsultationRequestItem,
  ConsultationTopic,
  LightCondition,
  SpaceType,
} from "../types";
import { mediaUrl } from "@/utils/mediaUrl";

interface ConsultFormValues {
  customer_name: string;
  phone: string;
  email: string;
  topic: ConsultationTopic;
  space_type: SpaceType | "";
  light_condition: LightCondition | "";
  budget_range: string;
  preferred_contact_time: string;
  notes: string;
  website: string;
}

const T = LABELS.consultations;

export const ConsultRequestPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const plantSlug = searchParams.get("plant") ?? "";
  const topicParam = searchParams.get("topic") ?? "";
  const initialTopic: ConsultationTopic = CONSULTATION_TOPIC_OPTIONS.some(
    (opt) => opt.value === topicParam
  )
    ? (topicParam as ConsultationTopic)
    : CONSULTATION_DEFAULT_TOPIC;
  const { user, isAuthenticated } = useAuthStore();
  const openedAtRef = useRef<number>(Date.now());
  const [submitted, setSubmitted] = useState<ConsultationRequestItem | null>(null);

  const { data: selectedPlant } = useProductDetail(plantSlug);

  const {
    control,
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<ConsultFormValues>({
    defaultValues: {
      customer_name: user?.full_name ?? "",
      phone: user?.phone_number ?? "",
      email: user?.email ?? "",
      topic: initialTopic,
      space_type: "",
      light_condition: "",
      budget_range: "",
      preferred_contact_time: "",
      notes: "",
      website: "",
    },
  });

  useEffect(() => {
    if (!user) return;
    reset((prev) => ({
      ...prev,
      customer_name: prev.customer_name || user.full_name || "",
      phone: prev.phone || user.phone_number || "",
      email: prev.email || user.email || "",
    }));
  }, [user, reset]);

  const mutation = useMutation({
    mutationFn: consultationsApi.create,
    onSuccess: (data) => {
      setSubmitted(data);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    onError: (error) => {
      const fieldErrors = getApiFieldErrors(error);
      for (const field of ["customer_name", "phone", "email", "topic", "notes"] as const) {
        if (fieldErrors[field]) {
          setError(field, { message: fieldErrors[field] });
        }
      }
      setError("root", { message: getApiErrorMessage(error) });
    },
    meta: {
      successMessage: MESSAGES.CONSULTATION_CREATED,
      errorMessage: MESSAGES.CONSULTATION_CREATE_ERROR,
    },
  });

  const onSubmit = (values: ConsultFormValues) => {
    const elapsedSeconds = Math.max(
      0,
      Math.floor((Date.now() - openedAtRef.current) / CONSULTATION_MS_PER_SECOND)
    );
    mutation.mutate({
      customer_name: values.customer_name.trim(),
      phone: values.phone.trim(),
      email: values.email.trim(),
      topic: values.topic,
      plant: selectedPlant?.id ?? null,
      space_type: values.space_type,
      light_condition: values.light_condition,
      budget_range: values.budget_range.trim(),
      preferred_contact_time: values.preferred_contact_time.trim(),
      notes: values.notes.trim(),
      website: values.website,
      form_elapsed_seconds: elapsedSeconds,
    });
  };

  const clearPlant = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("plant");
    setSearchParams(next, { replace: true });
  };

  const handleResetNew = () => {
    setSubmitted(null);
    openedAtRef.current = Date.now();
    reset({
      customer_name: user?.full_name ?? "",
      phone: user?.phone_number ?? "",
      email: user?.email ?? "",
      topic: initialTopic,
      space_type: "",
      light_condition: "",
      budget_range: "",
      preferred_contact_time: "",
      notes: "",
      website: "",
    });
  };

  if (submitted) {
    return (
      <div className="max-w-2xl mx-auto py-8">
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardContent className="p-8 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold text-surface-900">{T.SUCCESS_TITLE}</h1>
            <p className="text-sm text-surface-600">{T.SUCCESS_DESC(submitted.request_code)}</p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {isAuthenticated && (
                <LinkCommon to={APP_ROUTES.MY_CONSULTS} variant="primary" size="sm">
                  {T.VIEW_MY_CONSULTS}
                </LinkCommon>
              )}
              <ButtonCommon variant="outline" size="sm" onClick={handleResetNew}>
                {T.SEND_ANOTHER}
              </ButtonCommon>
              <LinkCommon to={APP_ROUTES.CATALOG} variant="ghost" size="sm">
                {T.BACK_TO_CATALOG}
              </LinkCommon>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="pb-4 border-b border-surface-200 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-surface-900">{T.PAGE_TITLE}</h1>
          <p className="text-xs text-surface-500 mt-1">{T.PAGE_DESCRIPTION}</p>
        </div>
        {isAuthenticated && (
          <LinkCommon to={APP_ROUTES.MY_CONSULTS} variant="outline" size="sm">
            {T.VIEW_MY_CONSULTS}
          </LinkCommon>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <MessageCircle className="w-5 h-5 text-brand" />
            {T.FORM_TITLE}
          </CardTitle>
          <p className="text-xs text-surface-500">{T.FORM_SUBTITLE}</p>
        </CardHeader>
        <CardContent>
          <FormCommon noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {/* Hidden honeypot field against automated spam bots */}
            <div className="hidden" aria-hidden="true">
              <input type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
            </div>

            {selectedPlant && (
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-brand/20 bg-brand-sage/20">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-lg overflow-hidden bg-white border border-surface-200 shrink-0 flex items-center justify-center">
                    {selectedPlant.primary_image ? (
                      <img
                        src={mediaUrl(selectedPlant.primary_image)}
                        alt={selectedPlant.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Sprout className="w-5 h-5 text-surface-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-brand-700">{T.SELECTED_PLANT_LABEL}</p>
                    <p className="text-sm font-semibold text-surface-900 truncate">
                      {selectedPlant.name}
                    </p>
                  </div>
                </div>
                <ButtonCommon
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearPlant}
                  aria-label={T.REMOVE_PLANT}
                >
                  <X className="w-4 h-4" />
                </ButtonCommon>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <TextFieldCommon
                label={T.CUSTOMER_NAME}
                placeholder={T.CUSTOMER_NAME_PLACEHOLDER}
                required
                maxLength={255}
                error={errors.customer_name?.message}
                {...register("customer_name", {
                  required: VALIDATION_MESSAGES.REQUIRED(T.CUSTOMER_NAME),
                  minLength: { value: 2, message: VALIDATION_MESSAGES.NAME_MIN },
                })}
              />
              <TextFieldCommon
                label={T.PHONE}
                type="tel"
                placeholder={T.PHONE_PLACEHOLDER}
                required
                maxLength={20}
                error={errors.phone?.message}
                {...register("phone", {
                  required: VALIDATION_MESSAGES.PHONE_REQUIRED,
                  pattern: {
                    value: VIETNAM_PHONE_PATTERN,
                    message: VALIDATION_MESSAGES.PHONE_INVALID,
                  },
                })}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextFieldCommon
                label={T.EMAIL}
                type="email"
                placeholder={T.EMAIL_PLACEHOLDER}
                maxLength={254}
                error={errors.email?.message}
                {...register("email")}
              />
              <Controller
                name="topic"
                control={control}
                render={({ field }) => (
                  <SelectCommon
                    label={T.TOPIC}
                    required
                    options={CONSULTATION_TOPIC_OPTIONS}
                    value={field.value}
                    onChange={(e) => field.onChange(e.target.value)}
                    error={errors.topic?.message}
                  />
                )}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                name="space_type"
                control={control}
                render={({ field }) => (
                  <SelectCommon
                    label={T.SPACE_TYPE}
                    options={CONSULTATION_SPACE_OPTIONS}
                    value={field.value}
                    onChange={(e) => field.onChange(e.target.value)}
                  />
                )}
              />
              <Controller
                name="light_condition"
                control={control}
                render={({ field }) => (
                  <SelectCommon
                    label={T.LIGHT_CONDITION}
                    options={CONSULTATION_LIGHT_OPTIONS}
                    value={field.value}
                    onChange={(e) => field.onChange(e.target.value)}
                  />
                )}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextFieldCommon
                label={T.BUDGET_RANGE}
                placeholder={T.BUDGET_PLACEHOLDER}
                maxLength={100}
                {...register("budget_range")}
              />
              <TextFieldCommon
                label={T.PREFERRED_TIME}
                placeholder={T.PREFERRED_TIME_PLACEHOLDER}
                maxLength={100}
                {...register("preferred_contact_time")}
              />
            </div>

            <TextareaCommon
              label={T.NOTES}
              placeholder={T.NOTES_PLACEHOLDER}
              helperText={T.NOTES_HELPER}
              required
              rows={4}
              maxLength={2000}
              error={errors.notes?.message}
              {...register("notes", {
                required: VALIDATION_MESSAGES.REQUIRED(T.NOTES),
                validate: (val) =>
                  val.trim().length >= CONSULTATION_MIN_NOTES_LENGTH || T.NOTES_MIN_ERROR,
              })}
            />

            {errors.root?.message && (
              <p className="text-sm text-red-600 font-medium" role="alert">
                {errors.root.message}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-surface-100">
              <p className="text-xs text-surface-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-brand shrink-0" />
                {T.ANTI_SPAM_NOTE}
              </p>
              <ButtonCommon type="submit" variant="primary" isLoading={mutation.isPending}>
                {T.SUBMIT_BTN}
              </ButtonCommon>
            </div>
          </FormCommon>
        </CardContent>
      </Card>
    </div>
  );
};
