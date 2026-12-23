import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AxiosError, type AxiosResponse } from "axios";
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
import { signingTimeLeft } from "@/features/rentals/utils/signingDeadline";
import { addDays, rentalEndDate } from "@/features/rentals/utils/rentalPeriod";
import type { CustomerRentalOrder, FirstPayment } from "@/features/rentals/types";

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
    sendSigningCode: vi.fn(),
    sign: vi.fn(),
    pay: vi.fn(),
    confirmHandover: vi.fn(),
    rejectHandover: vi.fn(),
  },
}));

const api = vi.mocked(rentalsApi);
const ward = HCMC_WARD_OPTIONS[0];
const contractDocument = {
  version: "v1",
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
  payment_deadline: null,
  first_payment: null,
  delivery: null,
  handover: null,
  terms: [],
  failed_deliveries: 0,
  last_failure_reason: "",
  refund: null,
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
          <Route path="/account/rentals" element={<UserRentalList />} />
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
    term: "3 tháng",
    discount_percent: 2.5,
    discount_amount: "11250",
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

const contract = { id: "c1", contract_code: "HD-001", status: "DRAFT", sign_deadline: null,
    signed_date: null } as const;

describe("rental request", () => {
  it("prefills personal details and delivery address from the profile", async () => {
    vi.mocked(authApi.getMe).mockResolvedValue({
      id: "u1",
      email: "khach@plantify.vn",
      full_name: "Nguyễn Văn B",
      phone_number: "0901234567",
      id_card: "079123456789",
      ward_address: ward.fullAddress,
      street_address: "12 Lê Lợi",
    } as Awaited<ReturnType<typeof authApi.getMe>>);
    renderAt("/rentals/new?plant=kim-tien&variant=v1");
    expect(await screen.findByLabelText(/Số CCCD/)).toHaveValue("079123456789");
    expect(screen.getByLabelText(/Họ và tên/)).toHaveValue("Nguyễn Văn B");
    expect(screen.getByLabelText(/Email/)).toHaveValue("khach@plantify.vn");
    expect(screen.getByLabelText(/Số điện thoại liên hệ/)).toHaveValue("0901234567");
    expect(screen.getByText(new RegExp("12 Lê Lợi"))).toBeInTheDocument();
  });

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
      end_date: expect.any(String),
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

  it("shows the first-period rent when paying monthly, so the rows add up to the first payment", async () => {
    renderAt("/rentals/new?plant=kim-tien&variant=v1");
    await screen.findByText(/476\.250/);
    expect(screen.getByText("Tiền thuê kỳ 1 (trả lần đầu)").nextElementSibling).toHaveTextContent(/146\.250/);
  });

  it("quotes the chosen end date, at least seven days after the start", async () => {
    renderAt("/rentals/new?plant=kim-tien&variant=v1");
    await screen.findByText(/476\.250/);
    const start = screen.getByLabelText<HTMLInputElement>(/Ngày bắt đầu/);
    const end = screen.getByLabelText<HTMLInputElement>(/Ngày kết thúc/);
    expect(end.value).toBe(addDays(start.value, 6));

    const nextDay = addDays(start.value, 1);
    fireEvent.change(start, { target: { value: nextDay } });
    expect(end.value).toBe(addDays(nextDay, 6));

    const chosen = addDays(nextDay, 40);
    fireEvent.change(end, { target: { value: chosen } });
    fireEvent.change(start, { target: { value: addDays(nextDay, 1) } });
    expect(end.value).toBe(chosen);
    await waitFor(() =>
      expect(api.quote.mock.lastCall?.[0]).toMatchObject({
        start_date: start.value,
        end_date: chosen,
      }),
    );

    const calls = api.quote.mock.calls.length;
    const tooLong = addDays(rentalEndDate(start.value, 36), 1);
    for (const value of ["", addDays(start.value, 5), tooLong]) {
      fireEvent.change(end, { target: { value } });
      expect(screen.getByText(/^Chọn ngày từ /)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Xem trước hợp đồng" })).toBeDisabled();
    }
    expect(api.quote).toHaveBeenCalledTimes(calls);
  });

  it("ends a term the day before the next period, like the server", () => {
    expect(rentalEndDate("2027-01-01", 6)).toBe("2027-06-30");
    expect(rentalEndDate("2026-12-15", 1)).toBe("2027-01-14");
    expect(rentalEndDate("2027-01-31", 1)).toBe("2027-02-27");
    expect(rentalEndDate("2028-02-29", 12)).toBe("2029-02-27");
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

  it("lists each term's rent once the contract has been extended", async () => {
    api.list.mockResolvedValue({
      data: [
        {
          ...order,
          end_date: "2027-06-30",
          terms: [
            { months: null, start_date: "2027-01-01", end_date: "2027-03-31", amount: "438750" },
            { months: 3, start_date: "2027-04-01", end_date: "2027-06-30", amount: "427500" },
          ],
        },
      ],
      pagination: { next: null, previous: null },
    });
    renderAt("/orders");
    const first = (await screen.findByText("Tiền thuê kỳ đầu")).parentElement as HTMLElement;
    expect(first).toHaveTextContent(/438\.750.*01\/01\/2027 - 31\/03\/2027/);
    const extension = screen.getByText("Tiền thuê gia hạn 3 tháng").parentElement as HTMLElement;
    expect(extension).toHaveTextContent(/427\.500.*01\/04\/2027 - 30\/06\/2027/);
    expect(screen.queryByText("Tổng tiền thuê")).not.toBeInTheDocument();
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

describe("first payment", () => {
  const HOUR = 60 * 60 * 1000;
  const firstPayment: FirstPayment = {
    deposit: "180000",
    rent: "146250",
    delivery_fee: "150000",
    total: "476250",
    status: null,
    in_progress: false,
    paid_at: null,
    can_pay: true,
    can_choose_cod: true,
    method: null,
    cod: false,
  };
  const signed = (overrides: Partial<CustomerRentalOrder> = {}): CustomerRentalOrder => ({
    ...order,
    status: "CONTRACT_SIGNED",
    payment_deadline: new Date(Date.now() + 47 * HOUR + HOUR / 2).toISOString(),
    first_payment: firstPayment,
    ...overrides,
  });
  const listOf = (item: CustomerRentalOrder) =>
    api.list.mockResolvedValue({ data: [item], pagination: { next: null, previous: null } });

  it("shows the amounts and sends the customer to VNPay", async () => {
    listOf(signed());
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    api.pay.mockResolvedValue("https://sandbox.vnpayment.vn/pay");
    renderAt("/orders");

    const panel = await screen.findByRole("region", { name: "Thanh toán lần đầu" });
    expect(panel).toHaveTextContent("trong 1 ngày 23 giờ nữa");
    expect(panel).toHaveTextContent("Tiền thuê tháng đầu");
    expect(panel).toHaveTextContent(/476\.250/);
    fireEvent.click(screen.getByRole("button", { name: "Thanh toán qua VNPay" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://sandbox.vnpayment.vn/pay"));
    expect(api.pay.mock.calls[0][0]).toBe("o1");
    vi.unstubAllGlobals();
  });

  it("shows why the payment could not start", async () => {
    listOf(signed());
    api.pay.mockRejectedValue(
      new AxiosError("Conflict", undefined, undefined, undefined, {
        status: 409,
        data: { error: { message: "Đã quá hạn thanh toán nên đơn thuê không còn hiệu lực." } },
      } as AxiosResponse),
    );
    renderAt("/orders");
    fireEvent.click(await screen.findByRole("button", { name: "Thanh toán qua VNPay" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("quá hạn thanh toán");
  });

  it("waits for VNPay after the customer comes back", async () => {
    api.list
      .mockResolvedValueOnce({
        data: [signed({ first_payment: { ...firstPayment, status: "PENDING", in_progress: true } })],
        pagination: { next: null, previous: null },
      })
      .mockResolvedValue({
        data: [signed({ status: "PAID", first_payment: { ...firstPayment, status: "SUCCESS", paid_at: "2026-12-16T03:00:00Z", can_pay: false } })],
        pagination: { next: null, previous: null },
      });
    renderAt("/orders?tab=RENTALS&rental_payment=RT1");
    expect(await screen.findByText("Đang chờ VNPay xác nhận thanh toán...")).toBeInTheDocument();
    expect(await screen.findByText(/Đã thanh toán lúc/, {}, { timeout: 7000 })).toBeInTheDocument();
    expect(screen.queryByText("Đang chờ VNPay xác nhận thanh toán...")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Thanh toán qua VNPay" })).not.toBeInTheDocument();
  }, 10000);
});

describe("delivery", () => {
  it("tells the customer when the plants arrive", async () => {
    api.list.mockResolvedValue({
      data: [
        {
          ...order,
          status: "PREPARED",
          delivery: {
            ship_code: "SHIP-1",
            status: "ASSIGNED",
            status_display: "Đã phân công",
            scheduled_date: "2027-01-01T13:30:00+07:00",
            slot: "AFTERNOON",
            slot_display: "Buổi chiều (13:30 – 17:30)",
            staff_name: "Shipper Một",
            staff_phone: "0902000011",
            fee: "0.00",
          },
        },
      ],
      pagination: { next: null, previous: null },
    });
    renderAt("/orders");
    expect(await screen.findByText(/Lịch giao: 01\/01\/2027, buổi chiều/)).toBeInTheDocument();
    expect(screen.getByText("Nhân viên giao: Shipper Một - 0902000011")).toBeInTheDocument();
    expect(screen.getByText("Đã chuẩn bị cây, chờ giao")).toBeInTheDocument();
    expect(screen.queryByText(/phí giao lại|thu phí/)).not.toBeInTheDocument();
  });

  it("explains a failed delivery while the shop books a new date", async () => {
    api.list.mockResolvedValue({
      data: [{ ...order, status: "PREPARED", failed_deliveries: 1, last_failure_reason: "Khách vắng mặt" }],
      pagination: { next: null, previous: null },
    });
    renderAt("/orders");
    expect(await screen.findByText(/Giao không thành lần 1: Khách vắng mặt/)).toBeInTheDocument();
  });

  it("warns about the fee of the second redelivery", async () => {
    api.list.mockResolvedValue({
      data: [
        {
          ...order,
          status: "PREPARED",
          failed_deliveries: 2,
          delivery: {
            ship_code: "SHIP-3",
            status: "ASSIGNED",
            status_display: "Đã phân công",
            scheduled_date: "2027-01-03T08:00:00+07:00",
            slot: "MORNING",
            slot_display: "Buổi sáng (08:00 – 12:00)",
            staff_name: "",
            staff_phone: "",
            fee: "100000.00",
          },
        },
      ],
      pagination: { next: null, previous: null },
    });
    renderAt("/orders");
    expect(await screen.findByText(/Lần giao lại này thu phí 100\.000/)).toBeInTheDocument();
    expect(screen.queryByText(/Giao không thành lần/)).not.toBeInTheDocument();
  });

  it("shows the refund of an order that could not be delivered", async () => {
    api.list.mockResolvedValue({
      data: [
        {
          ...order,
          status: "CANCELLED",
          cancel_reason: "Giao không thành 3 lần",
          refund: {
            refund_code: "HT1",
            amount: "1129500.00",
            reason: "",
            status: "PENDING",
            status_display: "Chờ xét duyệt hoàn tiền",
            created_at: "2027-01-05T09:00:00+07:00",
            processed_at: null,
            notes: "",
          },
        },
      ],
      pagination: { next: null, previous: null },
    });
    renderAt("/orders");
    const refund = await screen.findByRole("region", { name: "Hoàn tiền" });
    expect(refund).toHaveTextContent(/Số tiền hoàn: 1\.129\.500/);
    expect(refund).toHaveTextContent(/7 ngày làm việc/);
  });
});

describe("handover", () => {
  const handover = {
    id: "h1",
    status: "PENDING" as const,
    created_at: "2027-01-01T09:00:00+07:00",
    items: [
      { asset: "a1", asset_code: "KT-1", plant_name: "Kim tiền", size: "M", health: "Sinh trưởng tốt", photo: "http://img/kt-1.jpg" },
    ],
    notes: "Đặt cạnh cửa sổ",
    staff_name: "Shipper Một",
    responded_at: null,
    reject_reason: "",
  };
  const handingOver = { ...order, status: "HANDOVER" as const, handover };
  const listOf = (item: CustomerRentalOrder) =>
    api.list.mockResolvedValue({ data: [item], pagination: { next: null, previous: null } });

  it("shows each plant's photo and lets the customer confirm", async () => {
    listOf(handingOver);
    api.confirmHandover.mockResolvedValue(undefined);
    renderAt("/orders");
    const panel = await screen.findByRole("region", { name: "Biên bản bàn giao" });
    expect(panel).toHaveTextContent("KT-1");
    expect(screen.getByAltText("Ảnh cây KT-1 tại vị trí đặt")).toHaveAttribute("src", "http://img/kt-1.jpg");

    listOf({ ...handingOver, status: "ACTIVE", handover: { ...handover, status: "CONFIRMED", responded_at: "2027-01-01T09:30:00+07:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận đã nhận cây" }));
    await waitFor(() => expect(api.confirmHandover.mock.calls[0][0]).toBe("o1"));
    expect(await screen.findByText(/Hợp đồng đã bắt đầu hiệu lực/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xác nhận đã nhận cây" })).not.toBeInTheDocument();
  });

  it("asks for a reason before refusing", async () => {
    listOf(handingOver);
    api.rejectHandover.mockResolvedValue(undefined);
    renderAt("/orders");
    fireEvent.click(await screen.findByRole("button", { name: "Không đồng ý" }));
    const send = screen.getByRole("button", { name: "Gửi lý do" });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Lý do không đồng ý/), { target: { value: "Cây gãy cành" } });
    fireEvent.click(send);
    await waitFor(() =>
      expect(api.rejectHandover.mock.calls[0][0]).toEqual({ id: "o1", reason: "Cây gãy cành" }),
    );
  });
});

describe("contract signing", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const waiting = (timeLeft = 2 * DAY + DAY / 4): CustomerRentalOrder => ({
    ...order,
    status: "APPROVED",
    contract: {
      id: "c1",
      contract_code: "HD-001",
      status: "DRAFT",
      sign_deadline: new Date(Date.now() + timeLeft).toISOString(),
      signed_date: null,
    },
  });
  const page = (item: CustomerRentalOrder) => ({
    data: [item],
    pagination: { next: null, previous: null },
  });
  const conflict = (message: string) =>
    new AxiosError("Conflict", undefined, undefined, undefined, {
      status: 409,
      data: { error: { message } },
    } as AxiosResponse);

  async function openSigning() {
    renderAt("/orders");
    fireEvent.click(await screen.findByRole("button", { name: "Xem và ký" }));
    return screen.findByRole("checkbox", { name: /đồng ý với toàn bộ/ });
  }

  async function askForCode() {
    fireEvent.click(await openSigning());
    fireEvent.click(screen.getByRole("button", { name: "Gửi mã xác nhận qua email" }));
    return screen.findByLabelText("Mã xác nhận");
  }

  beforeEach(() => {
    api.list.mockResolvedValue(page(waiting()));
    api.getDocument.mockResolvedValue(contractDocument);
    api.sendSigningCode.mockResolvedValue({ email: "kh***@plantify.vn", resend_in: 60 });
  });

  it("describes the time left in the largest useful units", () => {
    const left = (ms: number) => signingTimeLeft(new Date(1e12 + ms).toISOString(), 1e12);
    expect(left(3 * DAY)).toBe("3 ngày");
    expect(left(2 * DAY + DAY / 4)).toBe("2 ngày 6 giờ");
    expect(left(DAY / 4)).toBe("6 giờ");
    expect(left(30_000)).toBe("1 phút");
    expect(left(0)).toBeUndefined();
  });

  it("signs with the emailed code after the customer agrees", async () => {
    const agree = await openSigning();
    expect(screen.getByText(/Còn 2 ngày [56] giờ/)).toBeInTheDocument();
    const send = screen.getByRole("button", { name: "Gửi mã xác nhận qua email" });
    expect(send).toBeDisabled();
    fireEvent.click(agree);
    fireEvent.click(send);

    const code = await screen.findByLabelText("Mã xác nhận");
    expect(api.sendSigningCode).toHaveBeenCalledWith("c1", "v1");
    expect(screen.getByText(/kh\*\*\*@plantify.vn/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Gửi lại mã sau/ })).toBeDisabled();

    const confirm = screen.getByRole("button", { name: "Ký hợp đồng" });
    fireEvent.change(code, { target: { value: "12a34" } });
    expect(code).toHaveValue("1234");
    expect(confirm).toBeDisabled();
    fireEvent.change(code, { target: { value: "123456" } });
    fireEvent.click(confirm);
    await waitFor(() => expect(api.sign).toHaveBeenCalledWith("c1", "123456"));
    await waitFor(() => expect(screen.queryByLabelText("Mã xác nhận")).not.toBeInTheDocument());
  });

  it("asks the customer to read again when the contract has changed", async () => {
    const code = await askForCode();
    api.sign.mockRejectedValue(conflict("Cửa hàng vừa cập nhật hợp đồng."));
    api.getDocument.mockResolvedValue({ ...contractDocument, version: "v2" });
    fireEvent.change(code, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Ký hợp đồng" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Cửa hàng vừa cập nhật hợp đồng.");
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    await waitFor(() => expect(api.getDocument).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Gửi mã xác nhận qua email" }));
    await waitFor(() => expect(api.sendSigningCode).toHaveBeenLastCalledWith("c1", "v2"));
  });

  it("lets the customer load the contract again after a failure", async () => {
    api.getDocument.mockRejectedValueOnce(new Error("offline"));
    renderAt("/orders");
    fireEvent.click(await screen.findByRole("button", { name: "Xem và ký" }));
    fireEvent.click(await screen.findByRole("button", { name: "Thử lại" }));
    expect(await screen.findByRole("checkbox")).toBeInTheDocument();
  });

  it("only shows the contract once the deadline has passed", async () => {
    api.list.mockResolvedValue(page(waiting(-1000)));
    renderAt("/orders");
    fireEvent.click(await screen.findByRole("button", { name: "Xem hợp đồng" }));
    await screen.findByTitle(/hợp đồng/i);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });
});
