import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { AdminRentalInvoice, RentalInvoice } from "@/features/admin/types";
import { AdminInvoicesPage } from "@/features/admin/pages/AdminInvoicesPage";
import { adminInvoicesApi } from "@/features/admin/api/adminInvoicesApi";
import { InvoicePanel } from "@/features/rentals/components/InvoicePanel";
import { rentalsApi } from "@/features/rentals/api/rentalsApi";
import type { CustomerRentalContract } from "@/features/rentals/types";
import { LABELS } from "@/constants/labels";

vi.mock("lucide-react", () => ({ X: () => null, Loader2: () => null, ChevronDown: () => null, PhoneCall: () => null }));
vi.mock("@/services/notifications", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));
vi.mock("@/features/admin/api/adminInvoicesApi", () => ({
  adminInvoicesApi: { list: vi.fn(), recordPayment: vi.fn() },
}));
vi.mock("@/features/rentals/api/rentalsApi", () => ({ rentalsApi: { payInvoice: vi.fn() } }));

const R = LABELS.rentals;
const A = LABELS.adminInvoices;

const invoice = (overrides: Partial<RentalInvoice> = {}): RentalInvoice => ({
  id: "i-2",
  invoice_code: "HDT-001-K02",
  period_number: 2,
  period_start: "2027-01-20",
  period_end: "2027-02-19",
  amount: "292500.00",
  issue_date: "2027-01-15",
  due_date: "2027-01-20",
  status: "ISSUED",
  status_display: "Chờ thanh toán",
  days_overdue: 0,
  reminder_level: 0,
  paid_at: null,
  payment_method: "",
  ...overrides,
});

const contract = (overrides: Partial<CustomerRentalContract> = {}): CustomerRentalContract => ({
  id: "c-1",
  contract_code: "HD-001",
  status: "ACTIVE",
  sign_deadline: null,
  signed_date: "2026-12-10",
  care_suspended_at: null,
  terminated_for_debt_at: null,
  invoices: [invoice(), invoice({ id: "i-3", invoice_code: "HDT-001-K03", period_number: 3, status: "SCHEDULED", status_display: "Chưa phát hành" })],
  ...overrides,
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

describe("Khách xem và trả hóa đơn tháng", () => {
  it("lists every period and only offers to pay the issued one", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    vi.mocked(rentalsApi.payInvoice).mockResolvedValue("https://sandbox.vnpayment.vn/pay");
    wrap(<InvoicePanel contract={contract()} />);

    expect(screen.getByText(/HDT-001-K02/)).toBeTruthy();
    expect(screen.getByText(/HDT-001-K03/)).toBeTruthy();
    const pay = screen.getAllByRole("button", { name: R.INVOICE_PAY });
    expect(pay).toHaveLength(1);
    fireEvent.click(pay[0]);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://sandbox.vnpayment.vn/pay"));
    expect(vi.mocked(rentalsApi.payInvoice).mock.calls[0][0]).toBe("i-2");
    vi.unstubAllGlobals();
  });

  it("warns when the invoice is late and when care is suspended", () => {
    wrap(<InvoicePanel contract={contract({ invoices: [invoice({ days_overdue: 2 })] })} />);
    expect(screen.getByText(R.INVOICE_LATE_RULES)).toBeTruthy();
    expect(screen.getByText(new RegExp(R.INVOICE_OVERDUE(2)))).toBeTruthy();
    cleanup();

    wrap(<InvoicePanel contract={contract({ care_suspended_at: "2027-01-27T00:00:00Z", invoices: [invoice({ days_overdue: 8 })] })} />);
    expect(screen.getByRole("alert").textContent).toBe(R.CARE_SUSPENDED);
  });

  it("shows nothing for a prepaid contract", () => {
    wrap(<InvoicePanel contract={contract({ invoices: [] })} />);
    expect(screen.queryByText(R.INVOICE_TITLE)).toBeNull();
  });
});

const adminInvoice = (overrides: Partial<AdminRentalInvoice> = {}): AdminRentalInvoice => ({
  ...invoice({ days_overdue: 3, reminder_level: 2 }),
  contract_id: "c-1",
  contract_code: "HD-001",
  customer_name: "Anh Bình",
  customer_phone: "0901234567",
  care_suspended_at: null,
  terminated_for_debt_at: null,
  needs_call: true,
  payment_note: "",
  ...overrides,
});

describe("Admin theo dõi hóa đơn tháng", () => {
  it("opens on overdue invoices and flags the ones to call", async () => {
    vi.mocked(adminInvoicesApi.list).mockResolvedValue([adminInvoice()]);
    wrap(<AdminInvoicesPage />);
    expect(await screen.findByText(A.NEEDS_CALL)).toBeTruthy();
    expect(screen.getByText(A.OVERDUE(3))).toBeTruthy();
    expect(vi.mocked(adminInvoicesApi.list)).toHaveBeenCalledWith("OVERDUE");

    fireEvent.click(screen.getByRole("button", { name: "Đã thanh toán" }));
    await waitFor(() => expect(vi.mocked(adminInvoicesApi.list)).toHaveBeenLastCalledWith("PAID"));
  });

  it("records a bank transfer", async () => {
    vi.mocked(adminInvoicesApi.list).mockResolvedValue([adminInvoice({ care_suspended_at: "2027-01-27T00:00:00Z" })]);
    vi.mocked(adminInvoicesApi.recordPayment).mockResolvedValue(adminInvoice({ status: "PAID" }));
    wrap(<AdminInvoicesPage />);
    expect(await screen.findByText(A.CARE_SUSPENDED)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: A.RECORD }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(A.RECORD_NOTE), { target: { value: " VCB 123 " } });
    fireEvent.click(within(dialog).getByRole("button", { name: A.RECORD_CONFIRM }));
    await waitFor(() =>
      expect(vi.mocked(adminInvoicesApi.recordPayment).mock.calls[0][0]).toEqual({
        id: "i-2",
        method: "BANK_TRANSFER",
        note: "VCB 123",
      }),
    );
  });
});
