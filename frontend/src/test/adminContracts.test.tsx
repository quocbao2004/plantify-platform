import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminContractsPage } from "@/features/admin/pages/AdminContractsPage";
import { AdminContractEditorPage } from "@/features/admin/pages/AdminContractEditorPage";
import { adminContractsApi } from "@/features/admin/api/adminContractsApi";
import { buildContractPage } from "@/features/rentals/components/contractPrint";
import type {
  ContractTemplate,
  RentalContract,
  RentalContractSummary,
} from "@/features/admin/types";

vi.mock("@/services/notifications", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));
vi.mock("@/features/admin/api/adminContractsApi", () => ({
  adminContractsApi: {
    getContracts: vi.fn(),
    getContract: vi.fn(),
    createContract: vi.fn(),
    updateContract: vi.fn(),
    changeStatus: vi.fn(),
    deleteContract: vi.fn(),
    getDocument: vi.fn(),
    preview: vi.fn(),
    getContractableOrders: vi.fn(),
    getFields: vi.fn(),
    getTemplates: vi.fn(),
    getTemplate: vi.fn(),
  },
}));

const api = vi.mocked(adminContractsApi);

const draft: RentalContractSummary = {
  id: "c1",
  contract_code: "HD-001",
  rental_order: "o1",
  order_code: "RO-001",
  customer_name: "Công ty ABC",
  customer_phone: "0901234567",
  signed_date: null,
  start_date: "2027-01-01",
  end_date: "2027-07-01",
  total_value: "3600000.00",
  deposit_amount: "900000.00",
  status: "DRAFT",
  status_display: "Dự thảo",
  created_at: "2026-12-14T00:00:00Z",
};

const template: ContractTemplate = {
  id: "t1",
  name: "Mẫu chuẩn",
  kind: "CONTRACT",
  is_default: true,
  header: "h1",
  footer: null,
  repeat_header: true,
  repeat_footer: true,
  content: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Bên B: " },
          { type: "variable", attrs: { key: "lessee.name", format: "default", condition: "always" } },
        ],
      },
    ],
  },
};

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin/contracts" element={<AdminContractsPage />} />
          <Route path="/admin/contracts/new" element={<AdminContractEditorPage />} />
          <Route path="/admin/contracts/:contractId" element={<AdminContractEditorPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
  api.getContracts.mockResolvedValue({ count: 1, results: [draft] });
  api.getFields.mockResolvedValue({
    groups: [
      {
        key: "contract",
        label: "Hợp đồng",
        fields: [{ key: "contract.deposit_amount", label: "Tiền cọc", type: "money" }],
      },
      {
        key: "lessee",
        label: "Khách thuê",
        fields: [{ key: "lessee.name", label: "Họ tên", type: "text" }],
      },
    ],
    components: [{ key: "plant_table", label: "Bảng danh sách cây thuê" }],
  });
  api.getTemplates.mockImplementation(async (kind) =>
    kind === "CONTRACT"
      ? [{ ...template, kind_display: "Mẫu hợp đồng", updated_at: "2026-12-14" }]
      : kind === "HEADER"
        ? [{ ...template, id: "h1", name: "Đầu trang A", kind, kind_display: "", updated_at: "" }]
        : [],
  );
  api.getTemplate.mockResolvedValue(template);
  api.getContractableOrders.mockResolvedValue([
    {
      id: "o1",
      order_code: "RO-001",
      user_email: "abc@example.com",
      start_date: "2027-01-01",
      end_date: "2027-07-01",
      total_rental_amount: "3600000.00",
      deposit_amount: "900000.00",
      delivery_address: "12 Lê Lợi",
      recipient_name: "Công ty ABC",
      recipient_phone: "0901234567",
      lessee_info: { id_number: "0312345678", representative: "Trần Thị C" },
    },
  ]);
});

afterEach(cleanup);

describe("AdminContractsPage", () => {
  it("signs a draft with the chosen date", async () => {
    api.changeStatus.mockResolvedValue({} as RentalContract);
    renderAt("/admin/contracts");

    fireEvent.click(await screen.findByRole("button", { name: "Thao tác" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Xác nhận ký" }));
    const dialog = screen.getByRole("dialog", { name: "Xác nhận hợp đồng đã ký" });
    fireEvent.change(within(dialog).getByLabelText("Ngày ký"), { target: { value: "2026-12-20" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận ký" }));

    await waitFor(() =>
      expect(api.changeStatus).toHaveBeenCalledWith("c1", {
        status: "ACTIVE",
        signed_date: "2026-12-20",
      }),
    );
  });

  it("only offers the actions each status allows", async () => {
    api.getContracts.mockResolvedValue({ count: 1, results: [{ ...draft, status: "ACTIVE" }] });
    renderAt("/admin/contracts");

    fireEvent.click(await screen.findByRole("button", { name: "Thao tác" }));
    expect(screen.getByRole("menuitem", { name: "Thanh lý" })).toBeDefined();
    expect(screen.getByRole("menuitem", { name: "Chấm dứt" })).toBeDefined();
    expect(screen.queryByRole("menuitem", { name: "Sửa" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Xóa" })).toBeNull();
  });
});

describe("AdminContractEditorPage", () => {
  it("fills the form from the order, inserts a field and saves the document", async () => {
    api.createContract.mockResolvedValue({} as RentalContract);
    renderAt("/admin/contracts/new");

    expect(await screen.findByText("Khách thuê · Họ tên")).toBeDefined();
    await screen.findByRole("option", { name: "RO-001 - Công ty ABC" });
    fireEvent.change(screen.getByLabelText("Đơn thuê"), { target: { value: "o1" } });
    expect(screen.getByLabelText<HTMLInputElement>("Tiền cọc (đồng)").value).toBe("900.000");
    expect(screen.getByLabelText<HTMLInputElement>("Họ tên / Tên công ty").value).toBe("Công ty ABC");
    expect(screen.getByDisplayValue("0312345678")).toBeDefined();
    expect(screen.getByDisplayValue("Trần Thị C")).toBeDefined();

    // Tìm không dấu trong mọi nhóm, rồi chèn.
    fireEvent.change(screen.getByLabelText("Tìm trường động"), { target: { value: "tien coc" } });
    fireEvent.click(screen.getByRole("button", { name: "Hợp đồng · Tiền cọc" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu hợp đồng" }));

    await waitFor(() => expect(api.createContract).toHaveBeenCalledTimes(1));
    const payload = api.createContract.mock.calls[0][0];
    expect(payload).toMatchObject({
      rental_order: "o1",
      total_value: "3600000",
      deposit_amount: "900000",
      signed_date: null,
      header: "h1",
    });
    const keys = JSON.stringify(payload.content).match(/"key":"[^"]+"/g);
    expect(keys).toContain('"key":"contract.deposit_amount"');
    expect(keys).toContain('"key":"lessee.name"');
  });

  it("stays usable without any order waiting for a contract", async () => {
    api.getContractableOrders.mockResolvedValue([]);
    api.preview.mockResolvedValue({
      body_html: "<p>Nội dung</p>",
      header_html: "",
      footer_html: "",
      repeat_header: true,
      repeat_footer: true,
    });
    renderAt("/admin/contracts/new");

    expect(await screen.findByText(/Chưa có đơn thuê nào cần lập hợp đồng/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Xem trước" }));
    expect(await screen.findByTitle("Bản in hợp đồng")).toBeDefined();
    expect(api.preview.mock.calls[0][0]).toMatchObject({ rental_order: null, total_value: null });
  });

  it("does not open a signed contract for editing", async () => {
    api.getContract.mockResolvedValue({
      ...draft,
      ...template,
      status: "ACTIVE",
      lessee_info: {} as RentalContract["lessee_info"],
    });
    renderAt("/admin/contracts/c1");

    expect(await screen.findByText(/đã ký nên không thể sửa/)).toBeDefined();
    expect(screen.queryByRole("button", { name: "Lưu hợp đồng" })).toBeNull();
  });
});

describe("buildContractPage", () => {
  const parts = { body_html: "<p>Thân</p>", header_html: "<p>Đầu</p>", footer_html: "<p>Cuối</p>" };

  it("repeats the header and footer through the print table", () => {
    const page = new DOMParser().parseFromString(
      buildContractPage({ ...parts, repeat_header: true, repeat_footer: false }),
      "text/html",
    );
    expect(page.querySelector("thead")?.textContent).toBe("Đầu");
    expect(page.querySelector("tfoot")).toBeNull();
    expect(page.querySelector("body > .footer")?.textContent).toBe("Cuối");
  });
});
