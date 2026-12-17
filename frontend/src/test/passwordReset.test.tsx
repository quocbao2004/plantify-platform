import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AxiosError, AxiosHeaders } from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { LABELS } from "@/constants/labels";
import { VALIDATION_MESSAGES } from "@/constants/messages";
import { authApi } from "@/features/auth/api/authApi";
import { ForgotPasswordPage } from "@/features/auth/pages/ForgotPasswordPage";
import { ResetPasswordPage } from "@/features/auth/pages/ResetPasswordPage";
import { ChangePasswordSection } from "@/features/auth/components/ChangePasswordSection";
import { notify } from "@/services/notifications";

vi.mock("@/services/notifications", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));

vi.mock("@/features/auth/api/authApi", () => ({
  authApi: { forgotPassword: vi.fn(), resetPassword: vi.fn(), changePassword: vi.fn() },
}));

const T = LABELS.auth;

function apiError(status: number, details: Record<string, string[]>) {
  const error = new AxiosError("Request failed");
  error.response = {
    status,
    statusText: "Error",
    data: { success: false, error: { code: "ERR", message: "", details } },
    headers: {},
    config: { headers: new AxiosHeaders() },
  };
  return error;
}

function renderAt(path: string, element: ReactNode, routePath = path.split("?")[0]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={routePath} element={element} />
          <Route path="/login" element={<p>Trang đăng nhập</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

describe("ForgotPasswordPage", () => {
  it("sends the email and shows the same answer whatever the address", async () => {
    vi.mocked(authApi.forgotPassword).mockResolvedValue("Nếu email này đã đăng ký tài khoản, chúng tôi đã gửi đường dẫn.");
    renderAt("/forgot-password", <ForgotPasswordPage />);

    fireEvent.change(field(T.EMAIL), { target: { value: " Khach@Example.com " } });
    fireEvent.click(screen.getByRole("button", { name: T.FORGOT_SUBMIT }));

    expect(await screen.findByText(T.FORGOT_SENT_TITLE)).toBeDefined();
    expect(vi.mocked(authApi.forgotPassword).mock.calls[0][0]).toBe("khach@example.com");
    expect(screen.getByRole("status").textContent).toMatch(/đã gửi đường dẫn/);
  });

  it("checks the email before sending", async () => {
    renderAt("/forgot-password", <ForgotPasswordPage />);
    fireEvent.click(screen.getByRole("button", { name: T.FORGOT_SUBMIT }));
    expect(await screen.findByText(VALIDATION_MESSAGES.EMAIL_REQUIRED)).toBeDefined();
    expect(authApi.forgotPassword).not.toHaveBeenCalled();
  });
});

describe("ResetPasswordPage", () => {
  const path = "/reset-password?uid=MQ&token=abc-123";

  it("saves the new password with the link's uid and token, then goes to login", async () => {
    vi.mocked(authApi.resetPassword).mockResolvedValue("Đặt lại mật khẩu thành công.");
    renderAt(path, <ResetPasswordPage />);

    fireEvent.change(field(T.NEW_PASSWORD), { target: { value: "Fern#Morning2027" } });
    fireEvent.change(field(T.CONFIRM_PASSWORD), { target: { value: "Fern#Morning2027" } });
    fireEvent.click(screen.getByRole("button", { name: T.RESET_SUBMIT }));

    expect(await screen.findByText("Trang đăng nhập")).toBeDefined();
    expect(vi.mocked(authApi.resetPassword).mock.calls[0][0]).toEqual({ uid: "MQ", token: "abc-123", new_password: "Fern#Morning2027" });
    expect(notify.success).toHaveBeenCalledWith("Đặt lại mật khẩu thành công.");
  });

  it("refuses passwords that do not match", async () => {
    renderAt(path, <ResetPasswordPage />);
    fireEvent.change(field(T.NEW_PASSWORD), { target: { value: "Fern#Morning2027" } });
    fireEvent.change(field(T.CONFIRM_PASSWORD), { target: { value: "Fern#Morning2028" } });
    fireEvent.click(screen.getByRole("button", { name: T.RESET_SUBMIT }));
    expect(await screen.findByText(VALIDATION_MESSAGES.PASSWORD_MISMATCH)).toBeDefined();
    expect(authApi.resetPassword).not.toHaveBeenCalled();
  });

  it("explains an expired link and offers a new request", async () => {
    vi.mocked(authApi.resetPassword).mockRejectedValue(
      apiError(400, { token: ["Đường dẫn đặt lại mật khẩu không hợp lệ hoặc đã hết hạn."] })
    );
    renderAt(path, <ResetPasswordPage />);
    fireEvent.change(field(T.NEW_PASSWORD), { target: { value: "Fern#Morning2027" } });
    fireEvent.change(field(T.CONFIRM_PASSWORD), { target: { value: "Fern#Morning2027" } });
    fireEvent.click(screen.getByRole("button", { name: T.RESET_SUBMIT }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/hết hạn/);
    expect(screen.getByRole("link", { name: T.RESET_REQUEST_AGAIN })).toBeDefined();
  });

  it("disables the form when the link has no token", () => {
    renderAt("/reset-password", <ResetPasswordPage />);
    expect(screen.getByRole("alert").textContent).toMatch(/không đầy đủ/);
    expect(screen.getByRole("button", { name: T.RESET_SUBMIT }).closest("fieldset")?.disabled).toBe(true);
  });
});

describe("ChangePasswordSection", () => {
  const fill = (current: string, next: string) => {
    fireEvent.change(field(T.CURRENT_PASSWORD), { target: { value: current } });
    fireEvent.change(field(T.NEW_PASSWORD), { target: { value: next } });
    fireEvent.change(field(T.CONFIRM_PASSWORD), { target: { value: next } });
    fireEvent.click(screen.getByRole("button", { name: T.CHANGE_PASSWORD_SUBMIT }));
  };

  it("changes the password and clears the form", async () => {
    vi.mocked(authApi.changePassword).mockResolvedValue("Đổi mật khẩu thành công.");
    renderAt("/profile", <ChangePasswordSection />);
    fill("Garden!Sunset2026", "Fern#Morning2027");

    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Đổi mật khẩu thành công."));
    expect(vi.mocked(authApi.changePassword).mock.calls[0][0]).toEqual({
      current_password: "Garden!Sunset2026",
      new_password: "Fern#Morning2027",
    });
    await waitFor(() => expect(field(T.CURRENT_PASSWORD).value).toBe(""));
  });

  it("shows a wrong current password next to its field", async () => {
    vi.mocked(authApi.changePassword).mockRejectedValue(
      apiError(400, { current_password: ["Mật khẩu hiện tại không đúng."] })
    );
    renderAt("/profile", <ChangePasswordSection />);
    fill("sai-mat-khau", "Fern#Morning2027");
    expect(await screen.findByText("Mật khẩu hiện tại không đúng.")).toBeDefined();
  });
});
