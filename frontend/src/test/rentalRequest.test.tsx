import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HCMC_WARD_OPTIONS } from "@/constants/hcmcLocations";
import { authApi } from "@/features/auth/api/authApi";
import { productsApi } from "@/features/catalog/api/productsApi";
import { rentalsApi } from "@/features/rentals/api/rentalsApi";
import { UserRentalList } from "@/features/rentals/components/UserRentalList";
import { estimateRentalDeposit } from "@/features/rentals/constants";
import { RentalRequestPage } from "@/features/rentals/pages/RentalRequestPage";
import { isValidCitizenId } from "@/features/rentals/utils/citizenId";
import type { CustomerRentalOrder } from "@/features/rentals/types";

vi.mock("@/features/auth/api/authApi", () => ({ authApi: { getMe: vi.fn() } }));
vi.mock("@/features/catalog/api/productsApi", () => ({
  productsApi: { getProductDetail: vi.fn() },
}));
vi.mock("@/features/rentals/api/rentalsApi", () => ({
  rentalsApi: {
    quote: vi.fn(),
    preview: vi.fn(),
    submit: vi.fn(),
    list: vi.fn(),
    cancel: vi.fn(),
    getDocument: vi.fn(),
  },
}));

const api = vi.mocked(rentalsApi);
const ward = HCMC_WARD_OPTIONS[0];
const contractDocument = {
  body_html: "<p>Hợp đồng</p>",
  header_html: "",
  footer_html: "",
  repeat_header: false,
  repeat_footer: false,
};

const order: CustomerRentalOrder = {
  id: "o1",
  order_code: "RO-001",
  status: "PENDING",
  start_date: "2027-01-01",
  end_date: "2027-03-31",
  total_rental_amount: "438750",
  deposit_amount: "180000",
  payment_plan: "MONTHLY",
  payment_plan_display: "Trả theo tháng",
  delivery_address: "12 Lê Lợi",
  recipient_name: "Nguyễn Văn B",
  recipient_phone: "0901234567",
  notes: "",
  cancel_reason: "",
  details: [
    {
      id: "d1",
      plant_name: "Kim tiền",
      plant_size: "M",
      image: null,
      quantity: 1,
      rental_price: "150000",
      total_price: "438750",
    },
  ],
  contract: null,
  created_at: "2026-12-15T00:00:00Z",
};

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/rentals/new" element={<RentalRequestPage />} />
          <Route path="/orders" element={<UserRentalList />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.scrollTo = vi.fn();
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
  vi.mocked(authApi.getMe).mockResolvedValue({
    id: "u1",
    email: "khach@plantify.vn",
    full_name: "Nguyễn Văn B",
    phone_number: "0901234567",
  } as Awaited<ReturnType<typeof authApi.getMe>>);
  vi.mocked(productsApi.getProductDetail).mockResolvedValue({
    id: "p1",
    name: "Kim tiền",
    slug: "kim-tien",
    is_active: true,
    variants: [
      { id: "v1", sku: "KT-M", size: "M", size_display: "Size M", can_rent: true, can_sell: true, is_active: true },
      { id: "v2", sku: "KT-S", size: "S", size_display: "Size S", can_rent: false, can_sell: true, is_active: true },
    ],
  } as unknown as Awaited<ReturnType<typeof productsApi.getProductDetail>>);
  api.quote.mockResolvedValue({
    items: [],
    discount_percent: 2.5,
    monthly_amount: "150000",
    total_rental_amount: "438750",
    deposit_amount: "180000",
    delivery_fee: "150000",
    first_period_amount: "146250",
    first_payment_amount: "476250",
  });
  api.preview.mockResolvedValue({
    ...contractDocument,
    total_rental_amount: "438750",
    deposit_amount: "180000",
  });
  api.submit.mockResolvedValue(order);
  api.list.mockResolvedValue({ data: [order], pagination: { next: null, previous: null } });
  api.getDocument.mockResolvedValue(contractDocument);
});

afterEach(cleanup);

async function fillForm() {
  await screen.findByText(/476\.250/);
  fireEvent.change(screen.getByLabelText(/Số CCCD/), { target: { value: "079 123 456 789" } });
  fireEvent.change(screen.getByLabelText(/Phường\/Xã, Quận\/Huyện/), {
    target: { value: ward.fullAddress },
  });
  fireEvent.change(screen.getByLabelText(/Số nhà, tên đường/), { target: { value: "12 Lê Lợi" } });
}

const contract = { id: "c1", contract_code: "HD-001", status: "DRAFT", signed_date: null } as const;

describe("rental request", () => {
  it("estimates the deposit as the higher of one month and 30% of the sale price", () => {
    expect(estimateRentalDeposit(150_000, 600_000)).toBe(180_000);
    expect(estimateRentalDeposit(80_000, 250_000)).toBe(80_000);
    expect(estimateRentalDeposit(80_000)).toBe(80_000);
  });

  it("previews the contract, then sends the amounts shown in it", async () => {
    renderAt("/rentals/new?plant=kim-tien&variant=v1");
    await fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Xem trước hợp đồng" }));

    const submit = await screen.findByRole("button", { name: "Gửi yêu cầu thuê" });
    expect(api.preview.mock.calls[0][0]).toMatchObject({
      items: [{ plant_detail: "v1", quantity: 1 }],
      months: 3,
      id_number: "079123456789",
      recipient_name: "Nguyễn Văn B",
      delivery_address: `12 Lê Lợi, ${ward.fullAddress}`,
      delivery_district: ward.district,
    });

    fireEvent.click(submit);
    expect(await screen.findByText("RO-001")).toBeInTheDocument();
    expect(api.submit.mock.calls[0][0]).toMatchObject({
      total_rental_amount: "438750",
      deposit_amount: "180000",
    });
  });

  it("quotes the number of months the customer types, within the limit", async () => {
    renderAt("/rentals/new?plant=kim-tien&variant=v1");
    await screen.findByText(/476\.250/);
    const months = screen.getByLabelText(/Thời hạn thuê/);
    fireEvent.change(months, { target: { value: "7" } });
    await waitFor(() => expect(api.quote.mock.lastCall?.[0]).toMatchObject({ months: 7 }));

    const calls = api.quote.mock.calls.length;
    for (const value of ["", "0", "2.5", "37"]) {
      fireEvent.change(months, { target: { value } });
      expect(screen.getByText("Nhập số tháng từ 1 đến 36.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Xem trước hợp đồng" })).toBeDisabled();
    }
    expect(api.quote).toHaveBeenCalledTimes(calls);
  });

  it("does not build a contract from incomplete details", async () => {
    renderAt("/rentals/new?plant=kim-tien&variant=v1");
    await screen.findByText(/476\.250/);
    fireEvent.change(screen.getByLabelText(/Thuê với tư cách/), { target: { value: "COMPANY" } });
    fireEvent.click(screen.getByRole("button", { name: "Xem trước hợp đồng" }));
    expect(await screen.findByText("Nhập mã số thuế.")).toBeInTheDocument();
    expect(screen.getByText("Nhập người đại diện của công ty.")).toBeInTheDocument();
    expect(screen.getByText("Chọn Phường/Xã nơi đặt cây.")).toBeInTheDocument();
    expect(api.preview).not.toHaveBeenCalled();
  });

  it("checks the structure of a citizen ID", () => {
    const now = new Date(2026, 11, 15);
    for (const id of ["079123456789", "096203456789", "101095456789"]) {
      expect(isValidCitizenId(id, now)).toBe(true);
    }
    for (const id of ["012345678912", "000095456789", "097095456789", "123456789"]) {
      expect(isValidCitizenId(id, now)).toBe(false);
    }
  });

  it("lists more wards as the customer scrolls", async () => {
    renderAt("/rentals/new?plant=kim-tien&variant=v1");
    const input = await screen.findByLabelText(/Phường\/Xã, Quận\/Huyện/);
    fireEvent.focus(input);
    const count = () => within(screen.getByRole("listbox")).getAllByRole("option").length;
    expect(count()).toBe(20);
    // jsdom không có kích thước nên mọi lần cuộn đều tính là đã tới cuối.
    fireEvent.scroll(screen.getByRole("listbox"));
    expect(count()).toBe(40);
    fireEvent.change(input, { target: { value: "phuong" } });
    expect(count()).toBe(20);
  });

  it("refuses a size that is not for rent", async () => {
    renderAt("/rentals/new?plant=kim-tien&variant=v2");
    expect(await screen.findByText("Cây này hiện không cho thuê")).toBeInTheDocument();
    expect(api.quote).not.toHaveBeenCalled();
  });
});

describe("customer rentals", () => {
  it("shows the contract once the store has drawn it up", async () => {
    const view = renderAt("/orders");
    await screen.findByText("RO-001");
    expect(screen.queryByRole("button", { name: "Xem hợp đồng" })).not.toBeInTheDocument();
    view.unmount();

    api.list.mockResolvedValue({
      data: [{ ...order, status: "APPROVED", contract }],
      pagination: { next: null, previous: null },
    });
    renderAt("/orders");
    fireEvent.click(await screen.findByRole("button", { name: "Xem hợp đồng" }));
    expect(await screen.findByTitle("Bản in hợp đồng")).toBeInTheDocument();
    expect(api.getDocument).toHaveBeenCalledWith("c1");
  });

  it("cancels after confirmation, and only before the contract is signed", async () => {
    api.cancel.mockResolvedValue(undefined);
    const view = renderAt("/orders");
    fireEvent.click(await screen.findByRole("button", { name: "Hủy yêu cầu" }));
    expect(api.cancel).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Xác nhận hủy" }));
    await waitFor(() => expect(api.cancel.mock.calls[0][0]).toEqual({ id: "o1" }));
    view.unmount();

    api.list.mockResolvedValue({
      data: [{ ...order, status: "CONTRACT_SIGNED", contract: { ...contract, status: "ACTIVE" } }],
      pagination: { next: null, previous: null },
    });
    renderAt("/orders");
    expect(await screen.findByRole("button", { name: "Xem hợp đồng" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hủy yêu cầu" })).not.toBeInTheDocument();
  });
});
