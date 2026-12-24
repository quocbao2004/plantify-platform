import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type {
  AdminClosing,
  AdminShipment,
  ContractClosing,
  DepositSettlement,
  RentalReturnRecord,
} from "@/features/admin/types";
import { AdminClosingsPage } from "@/features/admin/pages/AdminClosingsPage";
import { adminClosingsApi } from "@/features/admin/api/adminClosingsApi";
import { ClosingPanel } from "@/features/rentals/components/ClosingPanel";
import { rentalsApi } from "@/features/rentals/api/rentalsApi";
import { StaffRecallModal } from "@/features/staff/components/StaffRecallModal";
import { staffTasksApi } from "@/features/staff/api/staffTasksApi";
import { LABELS } from "@/constants/labels";

vi.mock("lucide-react", () => ({ X: () => null, Loader2: () => null, ChevronDown: () => null }));
vi.mock("@/services/notifications", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));
vi.mock("@/features/staff/components/ProofImageUploader", () => ({
  ProofImageUploader: ({ id, label, onChange }: { id: string; label: string; onChange: (url: string) => void }) => (
    <button type="button" onClick={() => onChange(`https://img.example/${id}.jpg`)}>
      {label}
    </button>
  ),
}));
vi.mock("@/features/staff/api/staffTasksApi", () => ({ staffTasksApi: { recall: vi.fn() } }));
vi.mock("@/features/rentals/api/rentalsApi", () => ({
  rentalsApi: { closing: vi.fn(), confirmReturn: vi.fn(), disputeReturn: vi.fn(), paySettlement: vi.fn() },
}));
vi.mock("@/features/admin/api/adminClosingsApi", () => ({
  adminClosingsApi: { list: vi.fn(), resolve: vi.fn(), settle: vi.fn(), refund: vi.fn() },
}));

const S = LABELS.staff;
const R = LABELS.rentals;
const A = LABELS.adminClosings;
const F = LABELS.refunds;

const record: RentalReturnRecord = {
  id: "r-1",
  items: [
    {
      asset: "a-1",
      asset_code: "KT-1",
      plant_name: "Kim tiền",
      size: "M",
      condition: "GOOD",
      condition_display: "Tốt",
      photo: "https://img.example/1.jpg",
      notes: "",
    },
    {
      asset: "a-2",
      asset_code: "KT-2",
      plant_name: "Kim tiền",
      size: "M",
      condition: "DAMAGED",
      condition_display: "Hư hại",
      photo: "https://img.example/2.jpg",
      notes: "Gãy thân",
    },
  ],
  notes: "",
  status: "PENDING",
  status_display: "Chờ khách xác nhận",
  confirm_deadline: "2026-12-19T03:00:00Z",
  responded_at: null,
  auto_confirmed: false,
  dispute_reason: "",
  dispute_response: "",
  resolved_at: null,
  created_by_name: "Shipper Một",
  created_at: "2026-12-17T03:00:00Z",
};

const settlement: DepositSettlement = {
  id: "s-1",
  deposit_amount: "360000.00",
  rent_owed: "0.00",
  compensation_amount: "120000.00",
  fee_amount: "0.00",
  refund_amount: "240000.00",
  amount_due: "0.00",
  compensation_lines: [{ asset_code: "KT-2", plant_name: "Kim tiền", severity: "Nhẹ", amount: "120000" }],
  status: "REFUNDING",
  status_display: "Chờ hoàn cọc",
  refund_due_date: "2026-12-25",
  payment_due_date: null,
  notes: "",
  refund_code: "HC1",
  refund_status: "PENDING",
  refund_status_display: "",
  refund_message: "",
  refund_method: "",
  refund_method_display: "",
  refund_processed_at: null,
  refund_receipt: "",
  refund_notes: "",
  completed_at: null,
  created_at: "2026-12-18T03:00:00Z",
};

const closing = (overrides: Partial<AdminClosing> = {}): AdminClosing => ({
  id: "c-1",
  contract_code: "HD-001",
  order_code: "RO-1",
  customer_name: "Anh Bình",
  customer_phone: "0901234567",
  end_date: "2026-12-16",
  status: "SETTLING",
  status_display: "Đã thu hồi, đang quyết toán",
  deposit_amount: "360000.00",
  return_record: { ...record, status: "CONFIRMED", status_display: "Đã xác nhận" },
  settlement: null,
  blockers: [],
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

describe("Nhân viên thu hồi cây", () => {
  const shipment = {
    id: "sh-1",
    ship_code: "SHIP-1",
    recipient_name: "Anh Bình",
    recipient_phone: "0901234567",
    delivery_address: "12 Võ Văn Tần",
    return_assets: [
      { id: "a-1", asset_code: "KT-1", plant_name: "Kim tiền", size: "M" },
      { id: "a-2", asset_code: "KT-2", plant_name: "Kim tiền", size: "M" },
    ],
  } as AdminShipment;

  it("needs a photo of every plant still there, then sends each plant's condition", async () => {
    vi.mocked(staffTasksApi.recall).mockResolvedValue(undefined);
    wrap(<StaffRecallModal shipment={shipment} onClose={vi.fn()} />);

    const submit = screen.getByRole("button", { name: S.RECALL_SUBMIT });
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getAllByRole("button", { name: S.RECALL_PHOTO })[0]);
    expect(submit).toBeDisabled();

    // Cây không còn tại nơi thuê thì không cần ảnh.
    fireEvent.change(screen.getAllByLabelText(S.RECALL_CONDITION)[1], { target: { value: "MISSING" } });
    expect(screen.getAllByRole("button", { name: S.RECALL_PHOTO })).toHaveLength(1);
    expect(submit).toBeEnabled();

    fireEvent.click(submit);
    await waitFor(() =>
      expect(staffTasksApi.recall).toHaveBeenCalledWith("sh-1", {
        items: [
          { asset: "a-1", condition: "GOOD", photo: "https://img.example/recall-photo-a-1.jpg", notes: "" },
          { asset: "a-2", condition: "MISSING", photo: "", notes: "" },
        ],
        notes: "",
      }),
    );
  });
});

describe("Khách xác nhận biên bản thu hồi", () => {
  it("shows each plant and confirms", async () => {
    vi.mocked(rentalsApi.closing).mockResolvedValue({ return_record: record, settlement: null });
    vi.mocked(rentalsApi.confirmReturn).mockResolvedValue({
      return_record: { ...record, status: "CONFIRMED" },
      settlement: null,
    } as ContractClosing);
    wrap(<ClosingPanel contractId="c-1" />);

    expect(await screen.findByText(/KT-2 - Kim tiền: Hư hại · Gãy thân/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: R.RETURN_CONFIRM }));
    await waitFor(() => expect(rentalsApi.confirmReturn).toHaveBeenCalled());
    expect(vi.mocked(rentalsApi.confirmReturn).mock.calls[0][0]).toBe("c-1");
    expect(await screen.findByText(R.RETURN_CONFIRMED)).toBeInTheDocument();
  });

  it("sends an opinion instead", async () => {
    vi.mocked(rentalsApi.closing).mockResolvedValue({ return_record: record, settlement: null });
    vi.mocked(rentalsApi.disputeReturn).mockResolvedValue({
      return_record: { ...record, status: "DISPUTED", dispute_reason: "KT-2 còn khỏe" },
      settlement: null,
    } as ContractClosing);
    wrap(<ClosingPanel contractId="c-1" />);

    fireEvent.click(await screen.findByRole("button", { name: R.RETURN_DISPUTE }));
    const send = screen.getByRole("button", { name: R.RETURN_DISPUTE_SEND });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText(R.RETURN_DISPUTE_LABEL), { target: { value: "KT-2 còn khỏe" } });
    fireEvent.click(send);
    await waitFor(() => expect(rentalsApi.disputeReturn).toHaveBeenCalled());
    expect(vi.mocked(rentalsApi.disputeReturn).mock.calls[0][0]).toEqual({ contractId: "c-1", reason: "KT-2 còn khỏe" });
  });

  it("shows the settlement and the refund deadline", async () => {
    vi.mocked(rentalsApi.closing).mockResolvedValue({
      return_record: { ...record, status: "CONFIRMED" },
      settlement,
    });
    wrap(<ClosingPanel contractId="c-1" />);

    expect(await screen.findByText(R.SETTLE_TITLE)).toBeInTheDocument();
    expect(screen.getByText(R.SETTLE_COMPENSATION_LINE("KT-2", "Kim tiền", "Nhẹ"))).toBeInTheDocument();
    expect(screen.getByText(R.SETTLE_REFUND)).toBeInTheDocument();
    expect(screen.getByText(R.SETTLE_REFUND_PENDING("25/12/2026"))).toBeInTheDocument();
  });

  it("asks the customer to pay what the deposit did not cover", async () => {
    vi.mocked(rentalsApi.closing).mockResolvedValue({
      return_record: { ...record, status: "CONFIRMED" },
      settlement: {
        ...settlement,
        status: "AWAITING_PAYMENT",
        refund_amount: "0",
        amount_due: "840000",
        payment_due_date: "2026-12-25",
      },
    });
    vi.mocked(rentalsApi.paySettlement).mockReturnValue(new Promise(() => {}));
    wrap(<ClosingPanel contractId="c-1" />);

    expect(await screen.findByText(R.SETTLE_DUE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: R.SETTLE_PAY }));
    await waitFor(() => expect(rentalsApi.paySettlement).toHaveBeenCalled());
  });
});

describe("Quản lý quyết toán cọc", () => {
  it("lists why a contract cannot be settled yet", async () => {
    vi.mocked(adminClosingsApi.list).mockResolvedValue([
      closing({ blockers: ["khách chưa xác nhận biên bản thu hồi"] }),
    ]);
    wrap(<AdminClosingsPage />);

    expect(await screen.findByText(A.BLOCKERS("khách chưa xác nhận biên bản thu hồi"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: A.SETTLE })).not.toBeInTheDocument();
  });

  it("draws up the settlement", async () => {
    vi.mocked(adminClosingsApi.list).mockResolvedValue([closing()]);
    vi.mocked(adminClosingsApi.settle).mockResolvedValue(closing({ settlement }));
    wrap(<AdminClosingsPage />);

    fireEvent.click(await screen.findByRole("button", { name: A.SETTLE }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: A.SETTLE }));
    await waitFor(() => expect(adminClosingsApi.settle).toHaveBeenCalled());
    expect(vi.mocked(adminClosingsApi.settle).mock.calls[0][0]).toEqual({ contractId: "c-1", notes: "" });
  });

  it("refunds through VNPay or by a transfer with its receipt", async () => {
    vi.mocked(adminClosingsApi.list).mockResolvedValue([closing({ settlement })]);
    vi.mocked(adminClosingsApi.refund).mockResolvedValue(closing({ settlement }));
    wrap(<AdminClosingsPage />);

    fireEvent.click(await screen.findByRole("button", { name: F.VNPAY }));
    await waitFor(() => expect(adminClosingsApi.refund).toHaveBeenCalled());
    expect(vi.mocked(adminClosingsApi.refund).mock.calls[0][0]).toEqual({ settlementId: "s-1", action: "vnpay" });

    await waitFor(() => expect(screen.getByRole("button", { name: F.MANUAL })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: F.MANUAL }));
    const submit = screen.getByRole("button", { name: F.MANUAL_SUBMIT });
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: F.RECEIPT }));
    fireEvent.click(submit);
    await waitFor(() => expect(adminClosingsApi.refund).toHaveBeenCalledTimes(2));
    expect(vi.mocked(adminClosingsApi.refund).mock.calls[1][0]).toEqual({
      settlementId: "s-1",
      action: "manual",
      receipt_image: "https://img.example/refund-receipt.jpg",
      notes: "",
    });
  });

  it("only lets a refund VNPay is processing be checked", async () => {
    vi.mocked(adminClosingsApi.list).mockResolvedValue([
      closing({ settlement: { ...settlement, refund_status: "PROCESSING", refund_status_display: "Đang hoàn tiền" } }),
    ]);
    wrap(<AdminClosingsPage />);

    expect(await screen.findByRole("button", { name: F.CHECK })).toBeEnabled();
    expect(screen.queryByRole("button", { name: F.VNPAY })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: F.MANUAL })).not.toBeInTheDocument();
  });
});
