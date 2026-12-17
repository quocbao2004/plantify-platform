import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { LABELS } from "@/constants/labels";
import { notify } from "@/services/notifications";
import { getApiErrorMessage, getApiFieldErrors } from "@/utils/apiError";
import { authApi } from "../api/authApi";
import { changePasswordSchema, type ChangePasswordFormValues } from "../schemas/authSchemas";
import { PasswordField } from "./PasswordField";

const T = LABELS.auth;
const EMPTY = { current_password: "", new_password: "", confirm_password: "" };

/** Đổi mật khẩu khi đã đăng nhập: phải nhập đúng mật khẩu hiện tại. */
export function ChangePasswordSection() {
  const { mutateAsync, isPending } = useMutation({
    mutationFn: authApi.changePassword,
    meta: { silentError: true },
  });
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY,
  });

  const save = async ({ current_password, new_password }: ChangePasswordFormValues) => {
    try {
      notify.success(await mutateAsync({ current_password, new_password }));
      reset(EMPTY);
    } catch (error) {
      const fields = getApiFieldErrors(error);
      if (fields.current_password) {
        setError("current_password", { type: "server", message: fields.current_password }, { shouldFocus: true });
      } else if (fields.new_password) {
        setError("new_password", { type: "server", message: fields.new_password }, { shouldFocus: true });
      } else {
        setError("root.server", { type: "server", message: getApiErrorMessage(error) });
      }
    }
  };

  return (
    <section aria-labelledby="change-password-heading" className="mt-8 border-t border-surface-100 pt-6">
      <h2 id="change-password-heading" className="flex items-center gap-2 text-base font-semibold text-brand-dark">
        <KeyRound className="h-4 w-4" aria-hidden="true" />
        {T.CHANGE_PASSWORD_TITLE}
      </h2>
      <p className="mt-1 text-xs text-surface-500">{T.CHANGE_PASSWORD_DESCRIPTION}</p>
      <FormCommon
        aria-label={T.CHANGE_PASSWORD_TITLE}
        noValidate
        isSubmitting={isPending}
        onSubmit={handleSubmit(save)}
        className="mt-4 grid max-w-md gap-3"
      >
        <PasswordField
          label={T.CURRENT_PASSWORD}
          autoComplete="current-password"
          error={errors.current_password?.message}
          {...register("current_password")}
        />
        <PasswordField
          label={T.NEW_PASSWORD}
          autoComplete="new-password"
          error={errors.new_password?.message}
          {...register("new_password")}
        />
        <PasswordField
          label={T.CONFIRM_PASSWORD}
          confirmation
          autoComplete="new-password"
          error={errors.confirm_password?.message}
          {...register("confirm_password")}
        />
        {errors.root?.server ? (
          <p role="alert" className="text-sm text-red-600">
            {errors.root.server.message}
          </p>
        ) : null}
        <div>
          <ButtonCommon type="submit" variant="outline" isLoading={isPending}>
            {T.CHANGE_PASSWORD_SUBMIT}
          </ButtonCommon>
        </div>
      </FormCommon>
    </section>
  );
}
