import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { adminContractsApi } from "@/features/admin/api/adminContractsApi";
import { adminRentalsApi } from "@/features/admin/api/adminRentalsApi";
import { AdminRentalsPage } from "@/features/admin/pages/AdminRentalsPage";
import type { AdminRentalOrderDetail } from "@/features/admin/types";

vi.mock("@/features/admin/api/adminRentalsApi", () => ({
  adminRentalsApi: {
    list: vi.fn(),
    get: vi.fn(),
    saveSurvey: vi.fn(),
    approve: vi.fn(),
    cancel: vi.fn(),
    assets: vi.fn(),
    assignAssets: vi.fn(),
    completeRefund: vi.fn(),
  },
}));

vi.mock("@/features/admin/api/adminContractsApi", () => ({
  adminContractsApi: { getDocument: vi.fn() },
}));

const api = vi.mocked(adminRentalsApi);

const order: AdminRentalOrderDetail = {
  id: "o1",
  order_code: "RO-001",
  status: "PENDING",
  start_date: "2027-01-01",
  end_date: "2027-03-31",
  total_rental_amount: "855000",
  deposit_amount: "360000",
  payment_plan: "PREPAID",
  payment_plan_display: "Trả trước toàn bộ",
  delivery_address: "12 Lê Lợi",
  recipient_name: "Trần Thị C",
  recipient_phone: "0901234567",
  notes: "",
  cancel_reason: "",
  payment_deadline: null,
  first_payment: null,
  delivery: null,
  handover: null,
  terms: [],
  failed_deliveries: 0,
  last_failure_reason: "",
  refund: null,
  assigned_assets: [],
  details: [
    {
      id: "d1",
      plant_name: "Kim tiền",
      plant_size: "M",
      image: null,
      quantity: 2,
      rental_price: "150000",
      total_price: "855000",
    },
  ],
  contract: null,
  created_at: "2026-12-15T09:00:00+07:00",
  user_email: "abc@example.com",
  lessee_info: { name: "Công ty ABC", id_number: "0312345678", representative: "Trần Thị C" },
  survey_notes: "",
  needs_survey: true,
  available_quantities: { d1: 5 },
};

const button = (name: string) => screen.getByRole("button", { name });

async function openOrder() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/admin/rentals"]}>
        <Routes>
          <Route path="/admin/rentals" element={<AdminRentalsPage />} />
          <Route path="/admin/contracts/:id" element={<p>Trang hợp đồng</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const row = (await screen.findByText("RO-001")).closest("tr")!;
  fireEvent.click(within(row).getByRole("button"));
  await screen.findByText("0312345678");
}

beforeEach(() => {
  vi.resetAllMocks();
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
  vi.mocked(adminContractsApi.getDocument).mockReturnValue(new Promise(() => {}));
  api.list.mockResolvedValue({ count: 1, results: [order] });
  api.get.mockResolvedValue(order);
});

afterEach(cleanup);

describe("AdminRentalsPage", () => {
  it("approves after confirmation, saving unsaved notes first, then shows the contract read-only", async () => {
    await openOrder();
    fireEvent.change(screen.getByLabelText(/Ghi chú khảo sát/), {
      target: { value: "Đủ sáng " },
    });
    fireEvent.click(button("Duyệt đơn"));
    expect(api.approve).not.toHaveBeenCalled();

    api.get.mockResolvedValue({
      ...order,
      status: "APPROVED",
      survey_notes: "Đủ sáng",
      available_quantities: {},
      contract: { id: "c1", contract_code: "HD-001", status: "DRAFT", sign_deadline: null, signed_date: null },
    });
    fireEvent.click(button("Xác nhận duyệt"));
    fireEvent.click(await screen.findByRole("button", { name: "Xem hợp đồng" }));
    await waitFor(() => expect(adminContractsApi.getDocument).toHaveBeenCalledWith("c1"));
    expect(screen.queryByText("Trang hợp đồng")).not.toBeInTheDocument();
    expect(api.saveSurvey).toHaveBeenCalledWith("o1", "Đủ sáng");
    expect(api.approve).toHaveBeenCalledWith("o1");
    expect(api.saveSurvey.mock.invocationCallOrder[0]).toBeLessThan(
      api.approve.mock.invocationCallOrder[0],
    );
  });

  it("warns when a survey is expected but has no notes", async () => {
    await openOrder();
    fireEvent.click(button("Duyệt đơn"));
    expect(screen.getByText(/chưa có ghi chú khảo sát/)).toBeInTheDocument();
  });

  it("only turns a request down with a reason", async () => {
    await openOrder();
    fireEvent.click(button("Từ chối"));
    expect(button("Xác nhận từ chối")).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Lý do từ chối/), { target: { value: " Ngoài khu vực " } });
    fireEvent.click(button("Xác nhận từ chối"));
    await waitFor(() => expect(api.cancel).toHaveBeenCalledWith("o1", "Ngoài khu vực"));
    expect(api.saveSurvey).not.toHaveBeenCalled();
  });

  it("does not approve when there are not enough plants", async () => {
    api.get.mockResolvedValue({ ...order, available_quantities: { d1: 1 } });
    await openOrder();
    expect(screen.getByText("Còn 1 cây cho thuê")).toBeInTheDocument();
    expect(button("Duyệt đơn")).toBeDisabled();
    expect(button("Từ chối")).toBeEnabled();
  });

  it("offers no review actions once the contract is signed", async () => {
    api.get.mockResolvedValue({
      ...order,
      status: "CONTRACT_SIGNED",
      available_quantities: {},
      contract: { id: "c1", contract_code: "HD-001", status: "ACTIVE", sign_deadline: null, signed_date: null },
    });
    await openOrder();
    expect(screen.queryByRole("button", { name: "Duyệt đơn" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hủy đơn" })).not.toBeInTheDocument();
    expect(button("Xem hợp đồng")).toBeInTheDocument();
  });

  it("picks healthy plants for a paid order and books the delivery", async () => {
    const paid: AdminRentalOrderDetail = {
      ...order,
      status: "PAID",
      available_quantities: {},
      contract: { id: "c1", contract_code: "HD-001", status: "ACTIVE", sign_deadline: null, signed_date: "2026-12-15T10:00:00+07:00" },
    };
    const asset = (id: string) => ({
      id,
      asset_code: id.toUpperCase(),
      health_condition: "EXCELLENT",
      health_display: "Sinh trưởng tốt",
      current_location: "Kho trung tâm",
      notes: "",
    });
    api.get.mockResolvedValue(paid);
    api.assets.mockResolvedValue({
      lines: [
        { detail: "d1", plant_name: "Kim tiền", plant_size: "M", quantity: 2, picked: [], free: ["kt-1", "kt-2", "kt-3"].map(asset) },
      ],
    });
    api.assignAssets.mockResolvedValue(undefined);
    await openOrder();

    fireEvent.click(button("Gán cây và hẹn giao"));
    const save = await screen.findByRole("button", { name: "Lưu và tạo vận đơn" });
    fireEvent.click(screen.getByLabelText(/KT-1/));
    expect(save).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/KT-3/));
    // Đủ số cây thì không chọn thêm được.
    expect(screen.getByLabelText(/KT-2/)).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Buổi giao/), { target: { value: "AFTERNOON" } });
    fireEvent.click(save);

    await waitFor(() =>
      expect(api.assignAssets).toHaveBeenCalledWith("o1", {
        assets: ["kt-1", "kt-3"],
        delivery_date: "2027-01-01",
        slot: "AFTERNOON",
      }),
    );
  });

  it("records the refund of an undelivered order", async () => {
    const refund = {
      refund_code: "HT1",
      amount: "1129500.00",
      reason: "",
      status: "PENDING" as const,
      status_display: "Chờ xét duyệt hoàn tiền",
      created_at: "2027-01-05T09:00:00+07:00",
      processed_at: null,
      notes: "",
    };
    api.get.mockResolvedValue({
      ...order,
      status: "CANCELLED",
      available_quantities: {},
      failed_deliveries: 3,
      last_failure_reason: "Khách vắng mặt",
      refund,
    });
    api.completeRefund.mockResolvedValue(undefined);
    await openOrder();
    expect(screen.getByText("3 lần, gần nhất: Khách vắng mặt")).toBeInTheDocument();
    fireEvent.click(button("Đã hoàn tiền"));
    fireEvent.change(screen.getByLabelText(/Ghi chú hoàn tiền/), { target: { value: " VNPay 123 " } });
    fireEvent.click(button("Xác nhận đã hoàn"));
    await waitFor(() => expect(api.completeRefund).toHaveBeenCalledWith("o1", "VNPay 123"));
  });

  it("filters by status and search text", async () => {
    await openOrder();
    fireEvent.change(screen.getByLabelText("Trạng thái"), { target: { value: "PENDING" } });
    fireEvent.change(screen.getByLabelText("Tìm đơn thuê"), { target: { value: " ABC " } });
    await waitFor(() =>
      expect(api.list).toHaveBeenLastCalledWith({ search: "ABC", status: "PENDING", page: 1 }),
    );
  });
});
