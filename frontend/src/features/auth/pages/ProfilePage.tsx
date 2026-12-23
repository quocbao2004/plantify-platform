import React, { useEffect, useMemo, useState } from "react";
import { useAuthStore } from "@/stores/authStore";
import {
  useLogout,
  useRequestPhoneOtp,
  useUpdateProfile,
  useVerifyPhoneOtp,
} from "@/features/auth/hooks/useAuth";
import { AddressAutocompleteCommon } from "@/components/common/AddressAutocompleteCommon";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { LinkCommon } from "@/components/common/LinkCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import {
  findHcmcWardByFullAddress,
  searchHcmcWards,
} from "@/constants/hcmcLocations";
import { LABELS } from "@/constants/labels";
import { VALIDATION_MESSAGES } from "@/constants/messages";
import {
  PROFILE_FULL_NAME_MAX,
  PROFILE_FULL_NAME_MIN,
  PROFILE_ID_CARD_REGEX,
  PROFILE_OTP_LENGTH,
  PROFILE_OTP_RESEND_SECONDS,
  PROFILE_PHONE_REGEX,
} from "@/features/auth/constants/profile";
import {
  UserRound,
  ShoppingBag,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  CheckCircle2,
  Pencil,
  Save,
  X,
  KeyRound,
  MapPin,
  CreditCard,
} from "lucide-react";
import { ChangePasswordSection } from "../components/ChangePasswordSection";

export const ProfilePage: React.FC = () => {
  const user = useAuthStore((state) => state.user);
  const logout = useLogout();
  const { mutate: updateProfile, isPending: isSaving } = useUpdateProfile();
  const { mutate: requestPhoneOtp, isPending: isRequestingOtp } =
    useRequestPhoneOtp();
  const { mutate: verifyPhoneOtp, isPending: isVerifyingOtp } =
    useVerifyPhoneOtp();

  const existingPhone = (user?.phone_number || "").trim();

  const [isEditing, setIsEditing] = useState(false);
  const [fullNameInput, setFullNameInput] = useState(user?.full_name || "");
  const [phoneInput, setPhoneInput] = useState(existingPhone);
  const [wardAddressInput, setWardAddressInput] = useState(
    user?.ward_address || ""
  );
  const [selectedWardOptionId, setSelectedWardOptionId] = useState("");
  const [streetAddressInput, setStreetAddressInput] = useState(
    user?.street_address || ""
  );
  const [idCardInput, setIdCardInput] = useState(user?.id_card || "");
  const [otpInput, setOtpInput] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [errors, setErrors] = useState<{
    full_name?: string;
    phone?: string;
    ward_address?: string;
    id_card?: string;
    otp_code?: string;
  }>({});

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const wardAutocompleteOptions = useMemo(
    () =>
      searchHcmcWards(wardAddressInput).map((item) => ({
        id: item.id,
        label: item.fullAddress,
      })),
    [wardAddressInput]
  );

  const startEditing = () => {
    const currentWard = (user?.ward_address || "").trim();
    const matchedWard = currentWard
      ? findHcmcWardByFullAddress(currentWard)
      : undefined;

    setFullNameInput(user?.full_name || "");
    setPhoneInput((user?.phone_number || "").trim());
    setWardAddressInput(currentWard);
    setSelectedWardOptionId(matchedWard?.id || "");
    setStreetAddressInput(user?.street_address || "");
    setIdCardInput(user?.id_card || "");
    setOtpInput("");
    setOtpSent(false);
    setOtpVerified(false);
    setDevOtpHint(null);
    setErrors({});
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setErrors({});
    setOtpInput("");
    setOtpSent(false);
    setOtpVerified(false);
    setDevOtpHint(null);
  };

  const trimmedPhone = phoneInput.trim();
  const isPhoneChanged = trimmedPhone !== existingPhone;
  const requiresOtp = Boolean(existingPhone) && isPhoneChanged;

  const handleSendOtp = () => {
    if (!trimmedPhone || !PROFILE_PHONE_REGEX.test(trimmedPhone)) {
      setErrors((prev) => ({
        ...prev,
        phone: !trimmedPhone
          ? VALIDATION_MESSAGES.PHONE_REQUIRED
          : VALIDATION_MESSAGES.PHONE_INVALID,
      }));
      return;
    }

    requestPhoneOtp(
      { new_phone: trimmedPhone },
      {
        onSuccess: (res) => {
          setOtpSent(true);
          setOtpVerified(false);
          setCooldown(res.cooldown || PROFILE_OTP_RESEND_SECONDS);
          setDevOtpHint(res.dev_otp || null);
          setErrors((prev) => ({
            ...prev,
            phone: undefined,
            otp_code: undefined,
          }));
        },
      }
    );
  };

  const handleVerifyOtp = () => {
    const cleanOtp = otpInput.trim();
    if (cleanOtp.length !== PROFILE_OTP_LENGTH) {
      setErrors((prev) => ({
        ...prev,
        otp_code: VALIDATION_MESSAGES.OTP_REQUIRED,
      }));
      return;
    }

    verifyPhoneOtp(
      { otp_code: cleanOtp },
      {
        onSuccess: () => {
          setOtpVerified(true);
          setErrors((prev) => ({ ...prev, otp_code: undefined }));
        },
        onError: () => {
          setOtpVerified(false);
          setErrors((prev) => ({
            ...prev,
            otp_code: VALIDATION_MESSAGES.OTP_VERIFY_REQUIRED,
          }));
        },
      }
    );
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: {
      full_name?: string;
      phone?: string;
      ward_address?: string;
      id_card?: string;
      otp_code?: string;
    } = {};

    const cleanName = fullNameInput.trim();
    if (cleanName.length < PROFILE_FULL_NAME_MIN) {
      nextErrors.full_name = VALIDATION_MESSAGES.NAME_MIN;
    } else if (cleanName.length > PROFILE_FULL_NAME_MAX) {
      nextErrors.full_name = VALIDATION_MESSAGES.NAME_MAX;
    }

    if (trimmedPhone) {
      if (!PROFILE_PHONE_REGEX.test(trimmedPhone)) {
        nextErrors.phone = VALIDATION_MESSAGES.PHONE_INVALID;
      }
    } else if (existingPhone) {
      nextErrors.phone = VALIDATION_MESSAGES.PHONE_REQUIRED;
    }

    const cleanWard = wardAddressInput.trim();
    const cleanStreet = streetAddressInput.trim();
    if (cleanWard && !findHcmcWardByFullAddress(cleanWard)) {
      nextErrors.ward_address = LABELS.checkout.SHIPPING_ADDRESS_INVALID_HCMC;
    }

    const cleanIdCard = idCardInput.trim();
    if (cleanIdCard && !PROFILE_ID_CARD_REGEX.test(cleanIdCard)) {
      nextErrors.id_card = VALIDATION_MESSAGES.ID_CARD_INVALID;
    }

    if (requiresOtp && !otpVerified) {
      nextErrors.otp_code = VALIDATION_MESSAGES.OTP_VERIFY_REQUIRED;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    updateProfile(
      {
        full_name: cleanName,
        ...(trimmedPhone ? { phone: trimmedPhone } : {}),
        ...(requiresOtp && otpInput.trim() ? { otp_code: otpInput.trim() } : {}),
        ward_address: cleanWard,
        street_address: cleanStreet,
        id_card: cleanIdCard,
      },
      {
        onSuccess: () => {
          setIsEditing(false);
          setOtpSent(false);
          setOtpVerified(false);
          setOtpInput("");
          setDevOtpHint(null);
          setErrors({});
        },
      }
    );
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="pb-4 border-b border-surface-200">
        <h1 className="text-2xl font-serif font-bold text-brand-dark">
          {LABELS.profile.TITLE}
        </h1>
        <p className="text-xs sm:text-sm text-surface-500 mt-1">
          {LABELS.profile.DESCRIPTION}
        </p>
      </div>

      <FormCommon
        onSubmit={handleSaveSubmit}
        isSubmitting={isSaving}
        className="bg-white rounded-2xl border border-surface-200/80 shadow-sm p-6 sm:p-8 space-y-6"
      >
        {/* User Summary Header */}
        <div className="flex items-center gap-4 sm:gap-6 pb-6 border-b border-surface-100">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-brand-sage/80 text-brand flex items-center justify-center font-serif text-2xl font-bold flex-shrink-0">
            {user?.full_name ? (
              user.full_name.trim().charAt(0).toUpperCase()
            ) : (
              <UserRound className="w-8 h-8" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-semibold text-brand-dark truncate">
              {user?.full_name || LABELS.profile.NOT_PROVIDED}
            </h2>
            <p className="text-sm text-surface-500 truncate mt-0.5">
              {user?.email}
            </p>
            <div className="flex items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {LABELS.profile.ACTIVE}
              </span>
              {user?.role === "ADMIN" && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {LABELS.profile.ROLE_ADMIN}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Info Grid (Inline Edit on ProfilePage) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Họ và tên */}
          <div className="p-4 rounded-xl bg-surface-50 border border-surface-100">
            <div className="flex items-center gap-2 text-surface-500 text-xs mb-1.5">
              <UserRound className="w-4 h-4" />
              <span>{LABELS.profile.FULL_NAME}</span>
            </div>
            {isEditing ? (
              <TextFieldCommon
                value={fullNameInput}
                onChange={(e) => {
                  setFullNameInput(e.target.value);
                  if (errors.full_name) {
                    setErrors((prev) => ({ ...prev, full_name: undefined }));
                  }
                }}
                placeholder={LABELS.profile.FULL_NAME_PLACEHOLDER}
                error={errors.full_name}
                disabled={isSaving}
              />
            ) : (
              <p className="text-sm font-medium text-surface-900">
                {user?.full_name || LABELS.profile.NOT_PROVIDED}
              </p>
            )}
          </div>

          {/* Email */}
          <div className="p-4 rounded-xl bg-surface-50 border border-surface-100">
            <div className="flex items-center gap-2 text-surface-500 text-xs mb-1.5">
              <Mail className="w-4 h-4" />
              <span>{LABELS.profile.EMAIL}</span>
            </div>
            <p className="text-sm font-medium text-surface-900">
              {user?.email || LABELS.profile.NOT_PROVIDED}
            </p>
          </div>

          {/* Số điện thoại (+ OTP nếu đổi số đã có) */}
          <div className="p-4 rounded-xl bg-surface-50 border border-surface-100 sm:col-span-2">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2 text-surface-500 text-xs">
                <Phone className="w-4 h-4" />
                <span>{LABELS.profile.PHONE}</span>
              </div>
              {isEditing && requiresOtp && otpVerified && (
                <BadgeCommon variant="success" size="sm">
                  {LABELS.profile.OTP_VERIFIED_BADGE}
                </BadgeCommon>
              )}
            </div>

            {isEditing ? (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2 items-start">
                  <div className="flex-1 w-full">
                    <TextFieldCommon
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(e.target.value);
                        setOtpVerified(false);
                        setOtpSent(false);
                        setOtpInput("");
                        setDevOtpHint(null);
                        if (errors.phone || errors.otp_code) {
                          setErrors((prev) => ({
                            ...prev,
                            phone: undefined,
                            otp_code: undefined,
                          }));
                        }
                      }}
                      placeholder={LABELS.profile.PHONE_PLACEHOLDER}
                      error={errors.phone}
                      disabled={isSaving}
                    />
                  </div>
                  {requiresOtp && !otpVerified && (
                    <ButtonCommon
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSendOtp}
                      isLoading={isRequestingOtp}
                      disabled={cooldown > 0 || isSaving}
                      className="h-10 shrink-0 whitespace-nowrap"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>
                        {cooldown > 0
                          ? LABELS.profile.OTP_RESEND_BTN(cooldown)
                          : LABELS.profile.OTP_SEND_BTN}
                      </span>
                    </ButtonCommon>
                  )}
                </div>

                {!existingPhone && (
                  <p className="text-xs text-emerald-700">
                    {LABELS.profile.ADD_PHONE_HINT}
                  </p>
                )}

                {requiresOtp && !otpVerified && (
                  <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-2.5">
                    <p className="text-xs text-amber-800">
                      {LABELS.profile.CHANGE_PHONE_OTP_HINT(user?.email || "")}
                    </p>
                    {devOtpHint && (
                      <p className="text-xs font-mono font-semibold text-brand-dark">
                        {LABELS.profile.OTP_DEV_HINT(devOtpHint)}
                      </p>
                    )}
                    {(otpSent || errors.otp_code) && (
                      <div className="flex flex-col sm:flex-row gap-2 items-start">
                        <div className="flex-1 w-full">
                          <TextFieldCommon
                            value={otpInput}
                            onChange={(e) => {
                              setOtpInput(e.target.value);
                              if (errors.otp_code) {
                                setErrors((prev) => ({
                                  ...prev,
                                  otp_code: undefined,
                                }));
                              }
                            }}
                            maxLength={PROFILE_OTP_LENGTH}
                            inputMode="numeric"
                            placeholder={LABELS.profile.OTP_INPUT_PLACEHOLDER}
                            error={errors.otp_code}
                            disabled={isVerifyingOtp || isSaving}
                          />
                        </div>
                        <ButtonCommon
                          type="button"
                          variant="brand"
                          size="sm"
                          onClick={handleVerifyOtp}
                          isLoading={isVerifyingOtp}
                          disabled={isSaving}
                          className="h-10 shrink-0 whitespace-nowrap"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>{LABELS.profile.OTP_VERIFY_BTN}</span>
                        </ButtonCommon>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm font-medium text-surface-900">
                {user?.phone_number || LABELS.profile.NOT_PROVIDED}
              </p>
            )}
          </div>

          {/* Địa chỉ (Gợi ý Phường/Xã TP.HCM + Số nhà, tên đường) */}
          <div className="p-4 rounded-xl bg-surface-50 border border-surface-100 sm:col-span-2">
            <div className="flex items-center gap-2 text-surface-500 text-xs mb-1.5">
              <MapPin className="w-4 h-4" />
              <span>{LABELS.profile.ADDRESS}</span>
            </div>
            {isEditing ? (
              <div className="space-y-3">
                <AddressAutocompleteCommon
                  label={LABELS.profile.WARD_ADDRESS}
                  value={wardAddressInput}
                  options={wardAutocompleteOptions}
                  selectedId={selectedWardOptionId}
                  placeholder={LABELS.checkout.SHIPPING_ADDRESS_PLACEHOLDER}
                  helperText={LABELS.checkout.SHIPPING_ADDRESS_HELPER}
                  noResultsText={LABELS.checkout.SHIPPING_ADDRESS_NO_RESULTS}
                  clearLabel={LABELS.checkout.SHIPPING_ADDRESS_CLEAR}
                  maxLength={255}
                  error={errors.ward_address}
                  onChange={(nextValue) => {
                    setWardAddressInput(nextValue);
                    const matched = findHcmcWardByFullAddress(nextValue);
                    setSelectedWardOptionId(matched?.id || "");
                    if (errors.ward_address) {
                      setErrors((prev) => ({
                        ...prev,
                        ward_address: undefined,
                      }));
                    }
                  }}
                  onSelectOption={(option) => {
                    setWardAddressInput(option.label);
                    setSelectedWardOptionId(option.id);
                    setErrors((prev) => ({
                      ...prev,
                      ward_address: undefined,
                    }));
                  }}
                  onClear={() => {
                    setWardAddressInput("");
                    setSelectedWardOptionId("");
                    setErrors((prev) => ({
                      ...prev,
                      ward_address: undefined,
                    }));
                  }}
                />
                <TextFieldCommon
                  label={LABELS.profile.STREET_ADDRESS}
                  placeholder={LABELS.checkout.STREET_ADDRESS_PLACEHOLDER}
                  value={streetAddressInput}
                  onChange={(e) => setStreetAddressInput(e.target.value)}
                  maxLength={255}
                  disabled={isSaving}
                />
              </div>
            ) : (
              <p className="text-sm font-medium text-surface-900">
                {[user?.street_address, user?.ward_address].filter(Boolean).join(", ") || LABELS.profile.NOT_PROVIDED}
              </p>
            )}
          </div>

          {/* CCCD / CMND (không bắt buộc) */}
          <div className="p-4 rounded-xl bg-surface-50 border border-surface-100">
            <div className="flex items-center gap-2 text-surface-500 text-xs mb-1.5">
              <CreditCard className="w-4 h-4" />
              <span>{LABELS.profile.ID_CARD}</span>
            </div>
            {isEditing ? (
              <TextFieldCommon
                value={idCardInput}
                onChange={(e) => {
                  setIdCardInput(e.target.value);
                  if (errors.id_card) {
                    setErrors((prev) => ({ ...prev, id_card: undefined }));
                  }
                }}
                placeholder={LABELS.profile.ID_CARD_PLACEHOLDER}
                error={errors.id_card}
                disabled={isSaving}
                maxLength={20}
              />
            ) : (
              <p className="text-sm font-medium text-surface-900">
                {user?.id_card || LABELS.profile.NOT_PROVIDED}
              </p>
            )}
          </div>

          {/* Vai trò */}
          <div className="p-4 rounded-xl bg-surface-50 border border-surface-100">
            <div className="flex items-center gap-2 text-surface-500 text-xs mb-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>{LABELS.profile.ROLE}</span>
            </div>
            <p className="text-sm font-medium text-surface-900">
              {user?.role === "ADMIN"
                ? LABELS.profile.ROLE_ADMIN
                : LABELS.profile.ROLE_CUSTOMER}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-surface-100">
          {isEditing ? (
            <>
              <ButtonCommon
                type="button"
                variant="outline"
                size="md"
                onClick={cancelEditing}
                disabled={isSaving}
                className="inline-flex items-center gap-2"
              >
                <X className="w-4 h-4" />
                <span>{LABELS.profile.CANCEL_EDIT}</span>
              </ButtonCommon>
              <ButtonCommon
                type="submit"
                variant="brand"
                size="md"
                isLoading={isSaving}
                disabled={requiresOtp && !otpVerified}
                className="inline-flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>{LABELS.profile.SAVE_CHANGES}</span>
              </ButtonCommon>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <LinkCommon
                  to="/account/orders"
                  variant="brand"
                  size="md"
                  className="inline-flex items-center gap-2"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{LABELS.profile.VIEW_ORDERS}</span>
                </LinkCommon>

                <ButtonCommon
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={startEditing}
                  className="inline-flex items-center gap-2"
                >
                  <Pencil className="w-4 h-4" />
                  <span>{LABELS.profile.EDIT_BUTTON}</span>
                </ButtonCommon>
              </div>

              <ButtonCommon
                type="button"
                variant="outline"
                size="md"
                onClick={logout}
                className="inline-flex items-center gap-2 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 hover:border-red-300"
              >
                <LogOut className="w-4 h-4" />
                <span>{LABELS.navigation.LOGOUT}</span>
              </ButtonCommon>
            </>
          )}
        </div>
      </FormCommon>
      <ChangePasswordSection />
    </div>
  );
};

export default ProfilePage;
