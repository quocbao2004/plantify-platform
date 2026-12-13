import React, { useEffect, useState } from "react";
import { LABELS } from "@/constants/labels";
import { VALIDATION_MESSAGES } from "@/constants/messages";
import { ModalCommon } from "@/components/common/ModalCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { SelectCommon, type SelectOption } from "@/components/common/SelectCommon";
import { CheckboxCommon } from "@/components/common/CheckboxCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { CreateAdminUserPayload } from "../types";

interface AdminCreateUserModalProps {
  open: boolean;
  defaultRole?: string;
  isLoading?: boolean;
  roleOptions: readonly SelectOption[];
  onClose: () => void;
  onSubmit: (payload: CreateAdminUserPayload) => void;
}

const PHONE_REGEX = /^(?:0[35789]\d{8}|\+?84[35789]\d{8})$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AdminCreateUserModal: React.FC<AdminCreateUserModalProps> = ({
  open,
  defaultRole = "CUSTOMER",
  isLoading = false,
  roleOptions,
  onClose,
  onSubmit,
}) => {
  const [formData, setFormData] = useState<CreateAdminUserPayload>({
    email: "",
    full_name: "",
    phone: "",
    password: "",
    role: defaultRole,
    is_active: true,
  });
  const [errors, setErrors] = useState<Partial<Record<keyof CreateAdminUserPayload, string>>>({});

  useEffect(() => {
    if (open) {
      setFormData({
        email: "",
        full_name: "",
        phone: "",
        password: "",
        role: defaultRole,
        is_active: true,
      });
      setErrors({});
    }
  }, [open, defaultRole]);

  const validate = (): boolean => {
    const nextErrors: Partial<Record<keyof CreateAdminUserPayload, string>> = {};
    if (!formData.email.trim()) nextErrors.email = VALIDATION_MESSAGES.EMAIL_REQUIRED;
    else if (!EMAIL_REGEX.test(formData.email.trim())) nextErrors.email = VALIDATION_MESSAGES.EMAIL_INVALID;

    if (formData.full_name.trim().length < 2) nextErrors.full_name = VALIDATION_MESSAGES.NAME_MIN;
    if (formData.password.length < 8) nextErrors.password = VALIDATION_MESSAGES.PASSWORD_REGISTER_MIN;

    if (formData.phone?.trim() && !PHONE_REGEX.test(formData.phone.trim())) {
      nextErrors.phone = VALIDATION_MESSAGES.PHONE_INVALID;
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    onSubmit({
      email: formData.email.trim(),
      full_name: formData.full_name.trim(),
      phone: formData.phone?.trim() || undefined,
      password: formData.password,
      role: formData.role,
      is_active: formData.is_active,
    });
  };

  return (
    <ModalCommon open={open} onClose={onClose} title={LABELS.admin.ACCOUNTS_MODAL_CREATE_TITLE}>
      <FormCommon onSubmit={handleSubmit} isSubmitting={isLoading} className="space-y-4 pt-1">
        <TextFieldCommon
          label={LABELS.auth.EMAIL}
          type="email"
          value={formData.email}
          onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
          error={errors.email}
          placeholder="email@plantify.vn"
          required
        />

        <TextFieldCommon
          label={LABELS.admin.CUSTOMERS_EDIT_FULL_NAME}
          value={formData.full_name}
          onChange={(e) => setFormData((p) => ({ ...p, full_name: e.target.value }))}
          error={errors.full_name}
          placeholder="Nguyễn Văn A"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <TextFieldCommon
            label={LABELS.admin.CUSTOMERS_EDIT_PHONE}
            value={formData.phone || ""}
            onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
            error={errors.phone}
            placeholder={LABELS.auth.PHONE_PLACEHOLDER}
          />
          <TextFieldCommon
            label={LABELS.admin.ACCOUNTS_CREATE_PASSWORD}
            type="password"
            value={formData.password}
            onChange={(e) => setFormData((p) => ({ ...p, password: e.target.value }))}
            error={errors.password}
            placeholder={LABELS.admin.ACCOUNTS_CREATE_PASSWORD_PLACEHOLDER}
            required
          />
        </div>

        <div className="space-y-3">
          <SelectCommon
            label={LABELS.admin.CUSTOMERS_EDIT_ROLE}
            options={roleOptions}
            value={formData.role}
            onChange={(e) => setFormData((p) => ({ ...p, role: e.target.value }))}
          />
          <div className="pt-1">
            <CheckboxCommon
              id="create-user-is-active"
              label={LABELS.admin.CUSTOMERS_FILTER_ACTIVE}
              checked={formData.is_active}
              onChange={(e) => setFormData((p) => ({ ...p, is_active: e.target.checked }))}
              labelClassName="text-xs font-medium text-surface-700"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-surface-100 flex items-center justify-end gap-2">
          <ButtonCommon type="button" variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
            {LABELS.admin.CUSTOMERS_EDIT_CANCEL}
          </ButtonCommon>
          <ButtonCommon type="submit" variant="brand" size="sm" isLoading={isLoading}>
            {LABELS.admin.ACCOUNTS_CREATE_SUBMIT}
          </ButtonCommon>
        </div>
      </FormCommon>
    </ModalCommon>
  );
};
