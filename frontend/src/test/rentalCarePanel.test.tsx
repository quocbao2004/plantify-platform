import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AdminMaintenanceTask } from "@/features/admin/types";
import { CarePanel } from "@/features/rentals/components/CarePanel";
import { rentalsApi } from "@/features/rentals/api/rentalsApi";
import { LABELS } from "@/constants/labels";

vi.mock("lucide-react", () => ({ Leaf: () => null, X: () => null, Loader2: () => null }));
vi.mock("@/services/notifications", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));
vi.mock("@/features/rentals/api/rentalsApi", () => ({
  rentalsApi: {
    care: vi.fn(),
    confirmCare: vi.fn(),
    disputeCare: vi.fn(),
    reportIssue: vi.fn(),
    damageReports: vi.fn().mockResolvedValue([]),
  },
}));

const T = LABELS.rentals;

const base: AdminMaintenanceTask = {
  id: "mt-1",
  rental_contract: "c-1",
  contract_code: "HD-001",
  delivery_address: "12 Võ Văn Tần",
  recipient_name: "Anh Bình",
  recipient_phone: "0901234567",
  plant_names: ["Kim tiền"],
  plants: [],
  items: [
    {
      id: "i-0",
      asset: "a-0",
      asset_code: "KT-0",
      health_status: "GOOD",
      photo: "https://img.example/kt-0.jpg",
      notes: "Đã lau lá",
      updated_at: "2026-12-16T08:00:00Z",
    },
  ],
  staff_name: "NV Chăm Sóc",
  task_code: "MT-1",
  task_type: "PERIODIC_CARE",
  title: "Chăm sóc định kỳ lần 1",
  scheduled_date: "2026-12-16T02:00:00Z",
  completed_date: "2026-12-16T03:00:00Z",
  status: "COMPLETED",
  health_status: "GOOD",
  reschedule_count: 0,
  customer_status: "PENDING",
  customer_status_display: "Chờ khách xác nhận",
  confirm_deadline: "2026-12-18T03:00:00Z",
  created_at: "2026-12-16T00:00:00Z",
  updated_at: "2026-12-16T00:00:00Z",
};

const upcoming: AdminMaintenanceTask = {
  ...base,
  id: "mt-2",
  items: [],
  status: "SCHEDULED",
  scheduled_date: "2026-12-30T02:00:00Z",
  completed_date: null,
  customer_status: "",
  confirm_deadline: null,
};

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CarePanel contractId="c-1" />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Chăm sóc cây của khách", () => {
  it("hiện lượt tới và phiếu chờ xác nhận kèm ảnh từng cây", async () => {
    vi.mocked(rentalsApi.care).mockResolvedValue([upcoming, base]);
    renderPanel();
    expect(await screen.findByAltText(T.CARE_PHOTO_ALT("KT-0"))).toBeTruthy();
    expect(screen.getByText(/Lượt tới:/)).toBeTruthy();
    expect(screen.getByText("Đã lau lá")).toBeTruthy();
    expect(screen.getByText("Chờ khách xác nhận")).toBeTruthy();
  });

  it("khách xác nhận phiếu", async () => {
    vi.mocked(rentalsApi.care).mockResolvedValue([base]);
    vi.mocked(rentalsApi.confirmCare).mockResolvedValue();
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: T.CARE_CONFIRM }));
    await waitFor(() => expect(vi.mocked(rentalsApi.confirmCare).mock.calls[0][0]).toBe("mt-1"));
  });

  it("khách phản hồi có vấn đề phải ghi nội dung", async () => {
    vi.mocked(rentalsApi.care).mockResolvedValue([base]);
    vi.mocked(rentalsApi.disputeCare).mockResolvedValue();
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: T.CARE_DISPUTE }));
    const send = screen.getByRole("button", { name: T.CARE_DISPUTE_SEND });
    expect(send.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText(T.CARE_DISPUTE_LABEL), { target: { value: "Lá vẫn bụi" } });
    fireEvent.click(send);
    await waitFor(() =>
      expect(vi.mocked(rentalsApi.disputeCare).mock.calls[0][0]).toEqual({ id: "mt-1", feedback: "Lá vẫn bụi" }),
    );
  });

  it("khách báo cây yếu", async () => {
    vi.mocked(rentalsApi.care).mockResolvedValue([]);
    vi.mocked(rentalsApi.reportIssue).mockResolvedValue();
    renderPanel();
    expect(await screen.findByText(T.CARE_NO_REPORT)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: T.CARE_REPORT_ISSUE }));
    fireEvent.change(screen.getByLabelText(T.CARE_ISSUE_LABEL), { target: { value: "KT-0 vàng lá" } });
    fireEvent.click(screen.getByRole("button", { name: T.CARE_ISSUE_SEND }));
    await waitFor(() =>
      expect(vi.mocked(rentalsApi.reportIssue).mock.calls[0][0]).toEqual({ contractId: "c-1", description: "KT-0 vàng lá" }),
    );
  });
});
