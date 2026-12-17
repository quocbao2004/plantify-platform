import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { authApi } from "../api/authApi";
import { useAuthStore } from "@/stores/authStore";
import { LoginPayload, RegisterPayload, SocialLoginPayload } from "../types";
import { MESSAGES } from "@/constants/messages";
import { notify } from "@/services/notifications";
import { destinationForRole, useAuthDestination } from "../utils/checkoutRedirect";

export const useLogin = () => {
  const navigate = useNavigate();
  const destination = useAuthDestination();
  const setAuth = useAuthStore((state) => state.setAuth);

  return useMutation({
    mutationFn: (payload: LoginPayload) => authApi.login(payload),
    meta: {
      successMessage: MESSAGES.LOGIN_SUCCESS,
      errorMessage: MESSAGES.LOGIN_ERROR,
    },
    onSuccess: (data: any) => {
      const user = data.user || data.data?.user;
      const tokens = data.tokens || data.data?.tokens;
      if (user && tokens) {
        setAuth(user, tokens);
      }
      navigate(destinationForRole(destination, user?.role), { replace: true });
    },
  });
};

export const useRegister = () => {
  const navigate = useNavigate();
  const destination = useAuthDestination();
  const setAuth = useAuthStore((state) => state.setAuth);

  return useMutation({
    mutationFn: (payload: RegisterPayload) => authApi.register(payload),
    meta: {
      successMessage: MESSAGES.REGISTER_SUCCESS,
      errorMessage: MESSAGES.REGISTER_ERROR,
    },
    onSuccess: (data) => {
      setAuth(data.user, data.tokens);
      navigate(destination, { replace: true });
    },
  });
};

export const useSocialLogin = () => {
  const navigate = useNavigate();
  const destination = useAuthDestination();
  const setAuth = useAuthStore((state) => state.setAuth);

  return useMutation({
    mutationFn: (payload: SocialLoginPayload) => authApi.socialLogin(payload),
    meta: {
      successMessage: MESSAGES.LOGIN_SUCCESS,
      errorMessage: MESSAGES.LOGIN_ERROR,
    },
    onSuccess: (data: any) => {
      const user = data.user || data.data?.user;
      const tokens = data.tokens || data.data?.tokens;
      if (user && tokens) {
        setAuth(user, tokens);
      }
      navigate(destinationForRole(destination, user?.role), { replace: true });
    },
  });
};

export const useLogout = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const logout = useAuthStore((state) => state.logout);

  return () => {
    logout();
    queryClient.clear();
    notify.success(MESSAGES.LOGOUT_SUCCESS);
    navigate("/login");
  };
};

export const useUpdateProfile = () => {
  const updateUser = useAuthStore((state) => state.updateUser);

  return useMutation({
    mutationFn: (payload: {
      full_name?: string;
      phone?: string;
      otp_code?: string;
      ward_address?: string;
      street_address?: string;
      id_card?: string;
    }) => authApi.updateMe(payload),
    meta: {
      successMessage: MESSAGES.PROFILE_UPDATED,
      errorMessage: MESSAGES.PROFILE_UPDATE_ERROR,
    },
    onSuccess: (updatedUser) => {
      updateUser(updatedUser);
    },
  });
};

export const useRequestPhoneOtp = () => {
  return useMutation({
    mutationFn: (payload?: { new_phone?: string }) =>
      authApi.requestPhoneOtp(payload),
    meta: {
      successMessage: MESSAGES.PROFILE_OTP_SENT,
      errorMessage: MESSAGES.PROFILE_OTP_SEND_ERROR,
    },
  });
};

export const useVerifyPhoneOtp = () => {
  return useMutation({
    mutationFn: (payload: { otp_code: string }) =>
      authApi.verifyPhoneOtp(payload),
    meta: {
      successMessage: MESSAGES.PROFILE_OTP_VERIFIED,
      errorMessage: MESSAGES.PROFILE_OTP_VERIFY_ERROR,
    },
  });
};
