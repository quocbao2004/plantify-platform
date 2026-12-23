import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { AdminShipment, PlantDamageReport } from "@/features/admin/types";
import { AdminDamageReportsPage } from "@/features/admin/pages/AdminDamageReportsPage";
import { adminDamageApi } from "@/features/admin/api/adminDamageApi";
import { DamageNotices } from "@/features/rentals/components/DamageNotices";
import { rentalsApi } from "@/features/rentals/api/rentalsApi";
import { StaffReplacementModal } from "@/features/staff/components/StaffReplacementModal";
import { staffTasksApi } from "@/features/staff/api/staffTasksApi";
import { LABELS } from "@/constants/labels";

vi.mock("lucide-react", () => ({ X: () => null, Loader2: () => null, UploadCloud: () => null, Trash2: () => null, ChevronDown: () => null }));
vi.mock("@/services/notifications", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));
vi.mock("@/features/admin/api/adminDamageApi", () => ({
  adminDamageApi: { list: vi.fn(), candidates: vi.fn(), assess: vi.fn(), resolveComplaint: vi.fn() },
}));
vi.mock("@/features/rentals/api/rentalsApi", () => ({
  rentalsApi: { damageReports: vi.fn(), complainDamage: vi.fn() },
}));
vi.mock("@/features/staff/api/staffTasksApi", () => ({
  staffTasksApi: { completeReplacement: vi.fn(), uploadImage: vi.fn() },
}));

const A = LABELS.adminDamage;
const R = LABELS.rentals;

const report: PlantDamageReport = {
  id: "d-1",
  contract: "c-1",
  contract_code: "HD-001",
  order_code: "RO-1",
  customer_name: "Anh Bình",
  customer_phone: "0901234567",
  delivery_address: "12 Võ Văn Tần",
  asset: "a-1",
  asset_code: "KT-1",
  at_return: false,
  plant_name: "Kim tiền",
  size: "M",
  source_task_code: "MT-1",
  evidence_photo: "https://img.example/kt-1.jpg",
  staff_notes: "Thối rễ",
  status: "PENDING_REVIEW",
  status_display: "Chờ quản lý đánh giá",
  cause: "",
  cause_display: "",
  severity: "",
  severity_display: "",
  assessment_notes: "",
  assessed_at: null,
  reference_price: "600000.00",
  compensation_amount: "0.00",
  compensation_status: "NONE",
  compensation_status_display: "Không bồi thường",
  complaint_deadline: null,
  complaint: "",
  complained_at: null,
  complaint_response: "",
  complaint_resolved_at: null,
  replacement_asset_code: "",
  replacement_date: null,
  replacement_status_display: "",
  replaced_at: null,
  created_at: "2026-12-16T03:00:00Z",
};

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

describe("Quản lý đánh giá hư hỏng", () => {
  it("đánh giá do khách, mức nặng: chọn cây thay và thấy trước tiền bồi thường", async () => {
    vi.mocked(adminDamageApi.list).mockResolvedValue([report]);
    vi.mocked(adminDamageApi.candidates).mockResolvedValue([{ id: "a-9", asset_code: "KT-9", health: "Sinh trưởng tốt" }]);
    vi.mocked(adminDamageApi.assess).mockResolvedValue({ ...report, status: "REPLACING" });
    wrap(<AdminDamageReportsPage />);

    fireEvent.click(await screen.findByRole("button", { name: A.ASSESS }));
    fireEvent.change(screen.getByLabelText(A.CAUSE), { target: { value: "CUSTOMER" } });
    expect(screen.getByText(/300\.000/)).toBeTruthy();
    expect(await screen.findByText("KT-9 · Sinh trưởng tốt")).toBeTruthy();
    const submit = screen.getByRole("button", { name: A.SUBMIT });
    expect(submit.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText(A.DELIVERY_DATE), { target: { value: "2026-12-17" } });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(vi.mocked(adminDamageApi.assess).mock.calls[0][0]).toMatchObject({
        id: "d-1",
        cause: "CUSTOMER",
        severity: "MAJOR",
        replacement_asset: "a-9",
        delivery_date: "2026-12-17",
      }),
    );
  });

  it("hư hại nhẹ không cần cây thay", async () => {
    vi.mocked(adminDamageApi.list).mockResolvedValue([report]);
    vi.mocked(adminDamageApi.candidates).mockResolvedValue([]);
    vi.mocked(adminDamageApi.assess).mockResolvedValue({ ...report, status: "RESOLVED" });
    wrap(<AdminDamageReportsPage />);
    fireEvent.click(await screen.findByRole("button", { name: A.ASSESS }));
    fireEvent.change(screen.getByLabelText(A.SEVERITY), { target: { value: "MINOR" } });
    expect(screen.getByText(A.MINOR_NOTE)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: A.SUBMIT }));
    await waitFor(() =>
      expect(vi.mocked(adminDamageApi.assess).mock.calls[0][0]).toMatchObject({
        severity: "MINOR",
        replacement_asset: null,
      }),
    );
  });

  it("cây hư lúc thu hồi chỉ tính bồi thường, không chọn cây thay", async () => {
    vi.mocked(adminDamageApi.list).mockResolvedValue([{ ...report, at_return: true }]);
    vi.mocked(adminDamageApi.assess).mockResolvedValue({ ...report, status: "RESOLVED" });
    wrap(<AdminDamageReportsPage />);
    fireEvent.click(await screen.findByRole("button", { name: A.ASSESS }));
    expect(screen.getByText(A.AT_RETURN_NOTE)).toBeTruthy();
    expect(screen.queryByLabelText(A.REPLACEMENT)).toBeNull();
    expect(adminDamageApi.candidates).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: A.SUBMIT }));
    await waitFor(() =>
      expect(vi.mocked(adminDamageApi.assess).mock.calls[0][0]).toMatchObject({
        severity: "MAJOR",
        replacement_asset: null,
      }),
    );
  });
});

describe("Thẻ biên bản khi khách khiếu nại", () => {
  it("đổi cây xong nhưng còn khiếu nại thì nhãn báo khiếu nại", async () => {
    vi.mocked(adminDamageApi.list).mockResolvedValue([
      {
        ...report,
        status: "RESOLVED",
        status_display: "Đã xử lý",
        compensation_status: "DISPUTED",
        compensation_status_display: "Khách đang khiếu nại",
      },
    ]);
    wrap(<AdminDamageReportsPage />);
    expect(await screen.findByText("Khách đang khiếu nại")).toBeTruthy();
    expect(screen.queryByText("Đã xử lý")).toBeNull();
  });
});

describe("Khách xem hư hỏng và khiếu nại", () => {
  it("khách khiếu nại khoản bồi thường còn trong hạn", async () => {
    const deadline = new Date(Date.now() + 86_400_000).toISOString();
    vi.mocked(rentalsApi.damageReports).mockResolvedValue([
      {
        ...report,
        status: "REPLACING",
        cause: "CUSTOMER",
        cause_display: "Do khách",
        severity: "MAJOR",
        severity_display: "Nặng",
        compensation_amount: "300000.00",
        compensation_status: "PENDING",
        compensation_status_display: "Chờ khách khiếu nại",
        complaint_deadline: deadline,
        assessment_notes: "Thân gãy do va đập",
        replacement_asset_code: "KT-9",
        replacement_date: "2026-12-17T02:00:00Z",
      },
    ]);
    vi.mocked(rentalsApi.complainDamage).mockResolvedValue();
    wrap(<DamageNotices contractId="c-1" />);

    expect(await screen.findByText("Do khách · Nặng")).toBeTruthy();
    expect(screen.getByText(LABELS.flow.DAMAGE.REPLACE_NOTE("KT-9", "17/12/2026"))).toBeTruthy();
    expect(screen.getByText(R.DAMAGE_REASON("Thân gãy do va đập"))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: R.DAMAGE_COMPLAIN }));
    fireEvent.change(screen.getByLabelText(R.DAMAGE_COMPLAIN_LABEL), { target: { value: "Cây yếu từ trước" } });
    fireEvent.click(screen.getByRole("button", { name: R.DAMAGE_COMPLAIN_SEND }));
    await waitFor(() =>
      expect(vi.mocked(rentalsApi.complainDamage).mock.calls[0][0]).toEqual({ id: "d-1", text: "Cây yếu từ trước" }),
    );
  });
});

describe("Nhân viên giao hoàn tất đổi cây", () => {
  it("cần ảnh cây mới mới hoàn tất được", () => {
    const shipment = {
      id: "s-1",
      ship_code: "SP-1",
      status: "SHIPPING",
      replacement: { report: "d-1", old_asset_code: "KT-1", new_asset_code: "KT-9", plant_name: "Kim tiền", size: "M" },
    } as unknown as AdminShipment;
    wrap(<StaffReplacementModal shipment={shipment} onClose={vi.fn()} />);
    expect(screen.getByText(LABELS.staff.REPLACE_HELP("KT-1", "KT-9"))).toBeTruthy();
    expect(screen.getByRole("button", { name: LABELS.staff.ACTION_REPLACE }).hasAttribute("disabled")).toBe(true);
    expect(staffTasksApi.completeReplacement).not.toHaveBeenCalled();
  });
});
