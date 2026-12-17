import { httpClient } from "@/services/api";
import { API_ENDPOINTS } from "@/constants";
import {
  LoginPayload,
  RegisterPayload,
  SocialLoginPayload,
  AuthResponse,
} from "../types";
import { User } from "@/types";
import { MESSAGES } from "@/constants/messages";

type ApiUser = User & { phone?: string };
type AuthApiData = Omit<AuthResponse, "user"> & { user: ApiUser };

function normalizeUser(user: ApiUser): User {
  return { ...user, phone_number: user.phone ?? user.phone_number };
}

function readAuthResponse(response: AuthApiData | { data: AuthApiData }): AuthResponse {
  if (!response || typeof response !== "object") {
    throw new Error(MESSAGES.INVALID_API_RESPONSE);
  }
  const payload = "data" in response ? response.data : response;
  if (!payload?.user?.id || typeof payload.tokens?.access !== "string" || !payload.tokens.access || typeof payload.tokens?.refresh !== "string" || !payload.tokens.refresh) {
    throw new Error(MESSAGES.INVALID_API_RESPONSE);
  }
  return {
    user: normalizeUser(payload.user),
    tokens: payload.tokens,
  };
}

type MessageResponse = { success: boolean; message: string };

export const authApi = {
  /** Luôn trả cùng một thông báo, dù email có đăng ký hay không. */
  forgotPassword: async (email: string): Promise<string> =>
    (await httpClient.post<MessageResponse>(API_ENDPOINTS.AUTH.FORGOT_PASSWORD, { email })).data.message,

  resetPassword: async (payload: { uid: string; token: string; new_password: string }): Promise<string> =>
    (await httpClient.post<MessageResponse>(API_ENDPOINTS.AUTH.RESET_PASSWORD, payload)).data.message,

  changePassword: async (payload: { current_password: string; new_password: string }): Promise<string> =>
    (await httpClient.post<MessageResponse>(API_ENDPOINTS.AUTH.CHANGE_PASSWORD, payload)).data.message,

  login: async (payload: LoginPayload): Promise<AuthResponse> => {
    const { data } = await httpClient.post<AuthResponse>(
      API_ENDPOINTS.AUTH.LOGIN,
      payload,
    );
    return readAuthResponse(data);
  },

  register: async (payload: RegisterPayload): Promise<AuthResponse> => {
    const { phone_number, ...fields } = payload;
    const { data } = await httpClient.post<AuthResponse>(
      API_ENDPOINTS.AUTH.REGISTER,
      { ...fields, phone: phone_number ?? "" },
    );
    return readAuthResponse(data);
  },

  socialLogin: async (payload: SocialLoginPayload): Promise<AuthResponse> => {
    const { data } = await httpClient.post<AuthResponse>(
      API_ENDPOINTS.AUTH.SOCIAL_LOGIN,
      payload,
    );
    return readAuthResponse(data);
  },

  googleLogin: async (
    tokenOrPayload: string | { access_token?: string; id_token?: string },
  ): Promise<AuthResponse> => {
    const payload =
      typeof tokenOrPayload === "string"
        ? { provider: "google", access_token: tokenOrPayload }
        : { provider: "google", ...tokenOrPayload };
    const { data } = await httpClient.post<AuthResponse>(
      API_ENDPOINTS.AUTH.SOCIAL_GOOGLE,
      payload,
    );
    return readAuthResponse(data);
  },

  getMe: async (): Promise<User> => {
    const { data } = await httpClient.get<ApiUser>(API_ENDPOINTS.AUTH.ME);
    return normalizeUser(data);
  },

  updateMe: async (payload: {
    full_name?: string;
    phone?: string;
    otp_code?: string;
    ward_address?: string;
    street_address?: string;
    id_card?: string;
  }): Promise<User> => {
    const { data } = await httpClient.patch<ApiUser | { data: ApiUser }>(
      API_ENDPOINTS.AUTH.ME,
      payload,
    );
    const userPayload =
      data && typeof data === "object" && "data" in data ? data.data : data;
    return normalizeUser(userPayload);
  },

  requestPhoneOtp: async (payload?: {
    new_phone?: string;
  }): Promise<{
    message: string;
    expires_in: number;
    cooldown: number;
    dev_otp?: string;
  }> => {
    const { data } = await httpClient.post<{
      message: string;
      expires_in: number;
      cooldown: number;
      dev_otp?: string;
    }>(API_ENDPOINTS.AUTH.PHONE_OTP_REQUEST, payload ?? {});
    return data;
  },

  verifyPhoneOtp: async (payload: {
    otp_code: string;
  }): Promise<{ verified: boolean; message: string }> => {
    const { data } = await httpClient.post<{
      verified: boolean;
      message: string;
    }>(API_ENDPOINTS.AUTH.PHONE_OTP_VERIFY, payload);
    return data;
  },
};
