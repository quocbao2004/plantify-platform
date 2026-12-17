import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { LinkCommon } from "@/components/common/LinkCommon";
import { LABELS } from "@/constants/labels";
import { notify } from "@/services/notifications";
import { getApiErrorMessage, getApiFieldErrors } from "@/utils/apiError";
import { authApi } from "../api/authApi";
import { AuthLayout } from "../components/AuthLayout";
import { PasswordField } from "../components/PasswordField";
import { resetPasswordSchema, type ResetPasswordFormValues } from "../schemas/authSchemas";

const T = LABELS.auth;

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const uid = params.get("uid") ?? "";
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const { mutateAsync, isPending } = useMutation({
    mutationFn: authApi.resetPassword,
    meta: { silentError: true },
  });
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { new_password: "", confirm_password: "" },
  });

  const save = async ({ new_password }: ResetPasswordFormValues) => {
    try {
      notify.success(await mutateAsync({ uid, token, new_password }));
      navigate("/login", { replace: true });
    } catch (error) {
      const fields = getApiFieldErrors(error);
      if (fields.new_password) {
        setError("new_password", { type: "server", message: fields.new_password }, { shouldFocus: true });
      } else {
        setError("root.server", { type: "server", message: fields.token ?? getApiErrorMessage(error) });
      }
    }
  };

  const linkProblem = !uid || !token ? T.RESET_LINK_MISSING : errors.root?.server?.message;

  return (
    <AuthLayout headingId="reset-heading">
      <div className="text-center mb-8">
        <h1 id="reset-heading" className="font-serif text-2xl sm:text-3xl font-bold text-brand-dark mb-2">
          {T.RESET_TITLE}
        </h1>
        <p className="text-xs sm:text-sm text-surface-500">{T.RESET_DESCRIPTION}</p>
      </div>

      {linkProblem ? (
        <div role="alert" className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {linkProblem}{" "}
          <LinkCommon to="/forgot-password" className="font-semibold underline">
            {T.RESET_REQUEST_AGAIN}
          </LinkCommon>
        </div>
      ) : null}

      <FormCommon
        aria-label={T.RESET_TITLE}
        noValidate
        isSubmitting={isPending}
        onSubmit={handleSubmit(save)}
        className="space-y-4"
      >
        <fieldset disabled={!uid || !token || isPending} className="space-y-4 min-w-0">
          <PasswordField
            label={T.NEW_PASSWORD}
            hideLabel
            variant="filled"
            autoComplete="new-password"
            placeholder={T.NEW_PASSWORD}
            error={errors.new_password?.message}
            {...register("new_password")}
          />
          <PasswordField
            label={T.CONFIRM_PASSWORD}
            confirmation
            hideLabel
            variant="filled"
            autoComplete="new-password"
            placeholder={T.CONFIRM_PASSWORD_PLACEHOLDER}
            error={errors.confirm_password?.message}
            {...register("confirm_password")}
          />
          <ButtonCommon type="submit" variant="brand" className="w-full h-11 rounded font-medium" isLoading={isPending}>
            {T.RESET_SUBMIT}
          </ButtonCommon>
        </fieldset>
      </FormCommon>

      <p className="text-xs text-center mt-6">
        <LinkCommon to="/login" className="font-semibold text-brand hover:underline">
          {T.BACK_TO_LOGIN}
        </LinkCommon>
      </p>
    </AuthLayout>
  );
}

export default ResetPasswordPage;
