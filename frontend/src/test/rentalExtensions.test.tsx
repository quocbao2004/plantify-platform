import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { ContractExtensions, RentalExtension } from "@/features/admin/types";
import { AdminExtensionsPage } from "@/features/admin/pages/AdminExtensionsPage";
import { adminExtensionsApi } from "@/features/admin/api/adminExtensionsApi";
import { ExtensionPanel } from "@/features/rentals/components/ExtensionPanel";
import { rentalsApi } from "@/features/rentals/api/rentalsApi";
import { LABELS } from "@/constants/labels";

vi.mock("lucide-react", () => ({ X: () => null, Loader2: () => null, ChevronDown: () => null }));
vi.mock("@/services/notifications", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));
vi.mock("@/features/admin/api/adminExtensionsApi", () => ({
  adminExtensionsApi: { list: vi.fn(), approve: vi.fn(), reject: vi.fn() },
}));
vi.mock("@/features/rentals/api/rentalsApi", () => ({
  rentalsApi: { extensions: vi.fn(), extensionQuote: vi.fn(), requestExtension: vi.fn(), payExtension: vi.fn() },
}));

const R = LABELS.rentals;
const A = LABELS.adminExtensions;

const day = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toLocaleDateString("sv-SE");
};

const extension: RentalExtension = {
  id: "e-1",
  contract: "c-1",
  contract_code: "HD-001",
  customer_name: "Anh Bình",
  customer_phone: "0901234567",
  months: 3,
  previous_end_date: day(10),
  start_date: day(11),
  new_end_date: day(100),
  amount: "855000.00",
  customer_note: "",
  status: "PENDING",
  status_display: "Chờ duyệt gia hạn",
  reviewed_at: null,
  reject_reason: "",
  paid_at: null,
  created_at: "2026-12-16T03:00:00Z",
};

const contractData = (data: RentalExtension[] = [], deadlineOffset = 7): ContractExtensions => ({
  end_date: day(10),
  earliest_start_date: day(11),
  request_deadline: day(deadlineOffset),
  options: [
    { months: 1, amount: "300000.00" },
    { months: 3, amount: "855000.00" },
  ],
  data,
});

function wrap(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Khách gia hạn hợp đồng", () => {
  it("chọn ngày bắt đầu và kết thúc rồi gửi yêu cầu", async () => {
    vi.mocked(rentalsApi.extensions).mockResolvedValue(contractData());
    vi.mocked(rentalsApi.extensionQuote).mockResolvedValue({ months: 1, days: 3, amount: "330000" });
    vi.mocked(rentalsApi.requestExtension).mockResolvedValue();
    wrap(<ExtensionPanel contractId="c-1" />);

    fireEvent.change(await screen.findByLabelText(R.EXTEND_START), { target: { value: day(12) } });
    fireEvent.change(screen.getByLabelText(R.EXTEND_END), { target: { value: day(45) } });
    fireEvent.change(screen.getByLabelText(R.EXTEND_NOTE), { target: { value: " Thuê tiếp " } });
    await waitFor(() => expect(screen.getByRole("button", { name: R.EXTEND_SEND }).hasAttribute("disabled")).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: R.EXTEND_SEND }));
    await waitFor(() =>
      expect(vi.mocked(rentalsApi.requestExtension).mock.calls[0][0]).toEqual({
        contractId: "c-1",
        start_date: day(12),
        end_date: day(45),
        note: "Thuê tiếp",
      }),
    );
  });

  it("quá hạn gửi thì không còn form", async () => {
    vi.mocked(rentalsApi.extensions).mockResolvedValue(contractData([], -1));
    wrap(<ExtensionPanel contractId="c-1" />);
    expect(await screen.findByText(/Đã quá hạn gửi gia hạn/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: R.EXTEND_SEND })).toBeNull();
  });

  it("đã duyệt thì khách thanh toán qua VNPay", async () => {
    vi.mocked(rentalsApi.extensions).mockResolvedValue(contractData([{ ...extension, status: "APPROVED" }]));
    vi.mocked(rentalsApi.payExtension).mockResolvedValue("https://sandbox.vnpayment.vn/pay");
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    wrap(<ExtensionPanel contractId="c-1" />);

    expect(screen.queryByRole("button", { name: R.EXTEND_SEND })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: R.EXTEND_PAY }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://sandbox.vnpayment.vn/pay"));
    vi.unstubAllGlobals();
  });
});

describe("Quản lý duyệt gia hạn", () => {
  it("duyệt yêu cầu", async () => {
    vi.mocked(adminExtensionsApi.list).mockResolvedValue([extension]);
    vi.mocked(adminExtensionsApi.approve).mockResolvedValue({ ...extension, status: "APPROVED" });
    wrap(<AdminExtensionsPage />);
    fireEvent.click(await screen.findByRole("button", { name: A.APPROVE }));
    await waitFor(() => expect(vi.mocked(adminExtensionsApi.approve).mock.calls[0][0]).toBe("e-1"));
  });

  it("từ chối phải có lý do", async () => {
    vi.mocked(adminExtensionsApi.list).mockResolvedValue([extension]);
    vi.mocked(adminExtensionsApi.reject).mockResolvedValue({ ...extension, status: "REJECTED" });
    wrap(<AdminExtensionsPage />);
    fireEvent.click(await screen.findByRole("button", { name: A.REJECT }));
    const reasonField = await screen.findByLabelText(A.REJECT_REASON);
    const confirm = within(document.querySelector("dialog") as HTMLElement).getByRole("button", { name: A.REJECT });
    expect(confirm.hasAttribute("disabled")).toBe(true);
    fireEvent.change(reasonField, { target: { value: "Hết cây cùng loại" } });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(vi.mocked(adminExtensionsApi.reject).mock.calls[0][0]).toEqual({ id: "e-1", reason: "Hết cây cùng loại" }),
    );
  });
});
