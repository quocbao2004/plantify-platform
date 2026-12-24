import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { ContractBuyouts } from "@/features/admin/types";
import { BuyoutPanel } from "@/features/rentals/components/BuyoutPanel";
import { rentalsApi } from "@/features/rentals/api/rentalsApi";
import { notify } from "@/services/notifications";
import { LABELS } from "@/constants/labels";

vi.mock("lucide-react", () => ({ X: () => null, Loader2: () => null, ChevronDown: () => null }));
vi.mock("@/services/notifications", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));
vi.mock("@/features/rentals/api/rentalsApi", () => ({
  rentalsApi: { buyoutQuote: vi.fn(), requestBuyout: vi.fn(), payBuyout: vi.fn() },
}));

const R = LABELS.rentals;

const plant = (code: string, bought = false) => ({
  asset: `a-${code}`,
  asset_code: code,
  plant_name: "Kim tiền",
  size: "M",
  sale_price: "600000.00",
  rent_paid: "427500",
  price: "386250",
  bought_out: bought,
  can_buy: !bought,
});

const quote = (overrides: Partial<ContractBuyouts> = {}): ContractBuyouts => ({
  plants: [plant("KT-0"), plant("KT-1")],
  deposit_available: "400000",
  rent_paid: "855000",
  buyouts: [],
  ...overrides,
});

function wrap(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("Khách mua lại cây đang thuê", () => {
  it("shows the BR-22 price and deducts one plant from the deposit", async () => {
    vi.mocked(rentalsApi.buyoutQuote).mockResolvedValue(quote());
    vi.mocked(rentalsApi.requestBuyout).mockResolvedValue({ buyout: {} as never });
    wrap(<BuyoutPanel contractId="c-1" />);

    fireEvent.click(await screen.findByRole("button", { name: R.BUYOUT_START }));
    fireEvent.click(screen.getAllByRole("checkbox")[0]);
    expect(screen.getByText(/Tổng tiền mua lại: 386\.250/)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: new RegExp("Cấn trừ") }));
    fireEvent.click(screen.getByRole("button", { name: R.BUYOUT_SUBMIT_DEPOSIT }));

    await waitFor(() => expect(notify.success).toHaveBeenCalled());
    expect(vi.mocked(rentalsApi.requestBuyout).mock.calls[0][0]).toEqual({
      contractId: "c-1",
      assets: ["a-KT-0"],
      payment_choice: "DEPOSIT",
    });
  });

  it("falls back to VNPay when the deposit cannot cover the plants", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    vi.mocked(rentalsApi.buyoutQuote).mockResolvedValue(quote());
    vi.mocked(rentalsApi.requestBuyout).mockResolvedValue({ buyout: {} as never, payment_url: "https://vnpay/pay" });
    wrap(<BuyoutPanel contractId="c-1" />);

    fireEvent.click(await screen.findByRole("button", { name: R.BUYOUT_START }));
    screen.getAllByRole("checkbox").forEach((box) => fireEvent.click(box));
    expect((screen.getByRole("radio", { name: new RegExp("Cấn trừ") }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(R.BUYOUT_ALL_NOTE)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: R.BUYOUT_SUBMIT_VNPAY }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://vnpay/pay"));
    expect(vi.mocked(rentalsApi.requestBuyout).mock.calls[0][0].payment_choice).toBe("VNPAY");
  });

  it("lists bought plants and hides the picker once everything is bought", async () => {
    vi.mocked(rentalsApi.buyoutQuote).mockResolvedValue(
      quote({
        plants: [plant("KT-0", true)],
        buyouts: [
          {
            id: "b-1",
            buyout_code: "ML1",
            items: [plant("KT-0")],
            amount: "386250.00",
            payment_choice: "DEPOSIT",
            payment_choice_display: "Cấn trừ vào tiền cọc",
            status: "COMPLETED",
            status_display: "Đã mua lại",
            completed_at: "2026-12-18T00:00:00Z",
            created_at: "2026-12-18T00:00:00Z",
          },
        ],
      }),
    );
    wrap(<BuyoutPanel contractId="c-1" />);
    expect(await screen.findByText(/Đã mua lại KT-0/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: R.BUYOUT_START })).toBeNull();
  });
});
