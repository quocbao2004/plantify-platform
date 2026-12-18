import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { AdminRentalReportPage } from "@/features/admin/pages/AdminRentalReportPage";
import { adminRentalReportApi, type RentalReport } from "@/features/admin/api/adminRentalReportApi";
import { LABELS } from "@/constants/labels";

vi.mock("lucide-react", () => ({ X: () => null, Loader2: () => null, ChevronDown: () => null, Download: () => null }));
vi.mock("@/features/admin/api/adminRentalReportApi", () => ({
  adminRentalReportApi: { get: vi.fn(), download: vi.fn() },
}));

const T = LABELS.adminRentalReport;

const report: RentalReport = {
  date_from: "2026-01-01",
  date_to: "2026-12-18",
  revenue_total: "1271250",
  revenue: [
    { key: "first_rent", label: "Tiền thuê kỳ đầu / trả trước", amount: "292500" },
    { key: "buyouts", label: "Bán cây (khách mua lại)", amount: "386250" },
  ],
  deposits: [{ key: "deposits_received", label: "Cọc nhận vào", amount: "360000" }],
  monthly: [{ month: "2026-12", revenue: "678750", first_rent: "292500", buyouts: "386250" }],
  operations: {
    new_requests: 3,
    cancelled_requests: 0,
    contracts_started: 2,
    contracts_active: 1,
    contracts_settling: 0,
    contracts_completed: 1,
    contracts_terminated_for_debt: 0,
    plants_on_rent: 2,
    plants_sold: 1,
    overdue_invoices: 1,
    overdue_amount: "185250",
  },
  top_plants: [{ plant_name: "Kim tiền", size: "M", quantity: 2, orders: 1 }],
  contracts: [],
  overdue: [
    {
      invoice_code: "HDT-1-K02",
      contract_code: "HD-1",
      customer: "Khách A",
      phone: "0900000000",
      due_date: "2026-12-14",
      days_overdue: 4,
      amount: "185250",
    },
  ],
};

function wrap(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Báo cáo cho thuê", () => {
  it("shows totals, months and overdue invoices", async () => {
    vi.mocked(adminRentalReportApi.get).mockResolvedValue(report);
    wrap(<AdminRentalReportPage />);
    expect(await screen.findByText("HDT-1-K02")).toBeTruthy();
    expect(screen.getByText(T.DAYS_LATE(4))).toBeTruthy();
    expect(screen.getByText(T.MONTH_LABEL("2026-12"))).toBeTruthy();
    expect(screen.getByText("Kim tiền (M)")).toBeTruthy();
    expect(vi.mocked(adminRentalReportApi.get)).toHaveBeenCalledWith("", "");
  });

  it("applies the chosen range and exports it", async () => {
    vi.mocked(adminRentalReportApi.get).mockResolvedValue(report);
    vi.mocked(adminRentalReportApi.download).mockResolvedValue(undefined);
    wrap(<AdminRentalReportPage />);
    await screen.findByText("HDT-1-K02");
    fireEvent.change(screen.getByLabelText(T.FROM), { target: { value: "2026-06-01" } });
    fireEvent.change(screen.getByLabelText(T.TO), { target: { value: "2026-06-30" } });
    fireEvent.click(screen.getByRole("button", { name: T.APPLY }));
    await waitFor(() => expect(vi.mocked(adminRentalReportApi.get)).toHaveBeenLastCalledWith("2026-06-01", "2026-06-30"));
    fireEvent.click(screen.getByRole("button", { name: T.EXPORT }));
    await waitFor(() =>
      expect(vi.mocked(adminRentalReportApi.download).mock.calls[0][0]).toEqual({ from: "2026-06-01", to: "2026-06-30" }),
    );
  });
});
