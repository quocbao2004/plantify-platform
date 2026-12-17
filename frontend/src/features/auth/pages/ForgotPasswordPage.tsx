import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { MailCheck } from "lucide-react";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { LinkCommon } from "@/components/common/LinkCommon";
import { LABELS } from "@/constants/labels";
import { getApiErrorMessage, getApiFieldErrors } from "@/utils/apiError";
import { authApi } from "../api/authApi";
import { AuthLayout } from "../components/AuthLayout";
import { forgotPasswordSchema, type ForgotPasswordFormValues } from "../schemas/authSchemas";

const T = LABELS.auth;

export function ForgotPasswordPage() {
  const [sentMessage, setSentMessage] = useState("");
  const { mutateAsync, isPending } = useMutation({
    mutationFn: authApi.forgotPassword,
    meta: { silentError: true },
  });
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    formState: { errors },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const send = async ({ email }: ForgotPasswordFormValues) => {
    try {
      setSentMessage(await mutateAsync(email));
    } catch (error) {
      const message = getApiFieldErrors(error).email ?? getApiErrorMessage(error);
      setError("email", { type: "server", message }, { shouldFocus: true });
    }
  };

  return (
    <AuthLayout headingId="forgot-heading">
      <div className="text-center mb-8">
        <h1 id="forgot-heading" className="font-serif text-2xl sm:text-3xl font-bold text-brand-dark mb-2">
          {sentMessage ? T.FORGOT_SENT_TITLE : T.FORGOT_TITLE}
        </h1>
        {!sentMessage ? <p className="text-xs sm:text-sm text-surface-500">{T.FORGOT_DESCRIPTION}</p> : null}
      </div>

      {sentMessage ? (
        <div className="space-y-5 text-center">
          <MailCheck className="mx-auto h-10 w-10 text-brand" aria-hidden="true" />
          <p role="status" className="text-sm text-surface-600">
            {sentMessage}
          </p>
          <ButtonCommon
            type="button"
            variant="outline"
            className="w-full h-11"
            isLoading={isPending}
            onClick={() => send({ email: getValues("email") })}
          >
            {T.FORGOT_RESEND}
          </ButtonCommon>
        </div>
      ) : (
        <FormCommon
          aria-label={T.FORGOT_TITLE}
          noValidate
          isSubmitting={isPending}
          onSubmit={handleSubmit(send)}
          className="space-y-4"
        >
          <TextFieldCommon
            label={T.EMAIL}
            hideLabel
            variant="filled"
            type="email"
            autoComplete="email"
            maxLength={254}
            placeholder={T.EMAIL_PLACEHOLDER}
            error={errors.email?.message}
            {...register("email")}
          />
          <ButtonCommon type="submit" variant="brand" className="w-full h-11 rounded font-medium" isLoading={isPending}>
            {T.FORGOT_SUBMIT}
          </ButtonCommon>
        </FormCommon>
      )}

      <p className="text-xs text-center mt-6">
        <LinkCommon to="/login" className="font-semibold text-brand hover:underline">
          {T.BACK_TO_LOGIN}
        </LinkCommon>
      </p>
    </AuthLayout>
  );
}

export default ForgotPasswordPage;
