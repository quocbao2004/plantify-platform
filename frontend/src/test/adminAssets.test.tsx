import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminAssetsPage } from "@/features/admin/pages/AdminAssetsPage";
import { adminAssetsApi } from "@/features/admin/api/adminAssetsApi";
import { buildLabelSheet, printAssetLabels } from "@/features/admin/utils/printAssetLabels";
import type { AdminPlantAsset } from "@/features/admin/types";
import { LABELS } from "@/constants/labels";

vi.mock("@/services/notifications", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));
vi.mock("@/features/admin/api/adminAssetsApi", () => ({
  adminAssetsApi: { getAssets: vi.fn(), getSummary: vi.fn(), getHistory: vi.fn(), getAllAssets: vi.fn() },
}));
vi.mock("@/features/admin/utils/printAssetLabels", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/admin/utils/printAssetLabels")>()),
  printAssetLabels: vi.fn(() => true),
}));

const T = LABELS.adminAssets;
const api = vi.mocked(adminAssetsApi);
const printed = vi.mocked(printAssetLabels);

const asset = (code: string, overrides: Partial<AdminPlantAsset> = {}): AdminPlantAsset => ({
  id: `id-${code}`,
  plant_detail: "d-1",
  plant_id: "p-1",
  plant_name: "Kim tiền",
  size: "M",
  sku: "KT-M",
  asset_code: code,
  status: "AVAILABLE",
  health_condition: "EXCELLENT",
  current_location: "Kho trung tâm",
  last_inspected_at: null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  ...overrides,
});

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AdminAssetsPage />
    </QueryClientProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
  api.getAssets.mockResolvedValue({
    count: 2,
    next: null,
    previous: null,
    results: [asset("KT-001"), asset("KT-002", { status: "RENTED", current_location: "Đang thuê" })],
  });
  api.getSummary.mockResolvedValue({
    total: 7,
    by_status: { AVAILABLE: 3, RENTED: 2, MAINTENANCE: 1, RESERVED: 0, RETIRED: 1, SOLD: 0 },
  });
});
afterEach(cleanup);

describe("AdminAssetsPage", () => {
  it("counts plants by status and filters by a tile", async () => {
    show();
    const rented = await screen.findByRole("button", { name: /Đang cho thuê\s*2/ });
    expect(screen.getByRole("button", { name: new RegExp(`${T.TOTAL}\\s*7`) })).toBeDefined();

    fireEvent.click(rented);
    await waitFor(() =>
      expect(api.getAssets).toHaveBeenLastCalledWith(expect.objectContaining({ status: "RENTED", page: 1 })),
    );
    expect(rented.getAttribute("aria-pressed")).toBe("true");
  });

  it("prints labels for the chosen plants", async () => {
    show();
    fireEvent.click(await screen.findByRole("checkbox", { name: T.SELECT_ROW("KT-002") }));
    fireEvent.click(screen.getByRole("button", { name: T.PRINT_SELECTED(1) }));
    expect(printed).toHaveBeenCalledWith([expect.objectContaining({ asset_code: "KT-002" })]);

    fireEvent.click(screen.getByRole("checkbox", { name: T.SELECT_PAGE }));
    expect(screen.getByRole("button", { name: T.PRINT_SELECTED(2) })).toBeDefined();
  });

  it("prints every plant of the current filter", async () => {
    api.getAllAssets.mockResolvedValue([asset("KT-001"), asset("KT-002")]);
    show();
    fireEvent.click(await screen.findByRole("button", { name: T.PRINT_FILTERED(2) }));
    await waitFor(() => expect(printed).toHaveBeenCalledTimes(1));
    expect(printed.mock.calls[0][0]).toHaveLength(2);
    expect(api.getAllAssets).toHaveBeenCalledWith(expect.objectContaining({ ordering: "code" }), expect.any(Number));
  });

  it("opens the history of a plant", async () => {
    api.getHistory.mockResolvedValue({
      asset: asset("KT-001"),
      events: [
        {
          kind: "RETURNED",
          title: "Thu hồi về kho",
          at: "2026-12-17T02:00:00Z",
          detail: "Hư hại · Gãy cành",
          photo: "https://img.example/back.jpg",
          contract_code: "HD-1",
        },
        { kind: "CREATED", title: "Nhập kho", at: "2026-12-01T00:00:00Z", detail: "KT-M", photo: "", contract_code: "" },
      ],
    });
    show();
    fireEvent.click(await screen.findByRole("button", { name: `${T.HISTORY} KT-001` }));
    const dialog = await screen.findByRole("dialog", { name: T.HISTORY_TITLE("KT-001") });
    expect(await within(dialog).findByText("Thu hồi về kho")).toBeDefined();
    expect(within(dialog).getByText(T.CONTRACT("HD-1"))).toBeDefined();
    expect(within(dialog).getByText("Nhập kho")).toBeDefined();
    expect(api.getHistory).toHaveBeenCalledWith("id-KT-001");
  });
});

describe("buildLabelSheet", () => {
  it("puts one escaped label per plant with a QR to its public page", () => {
    const html = buildLabelSheet([
      { asset_code: "KT-001", plant_name: "Kim <tiền>", size: "M" },
      { asset_code: "KT-002", plant_name: "Lưỡi hổ" },
    ]);
    expect(html.match(/class="label"/g)).toHaveLength(2);
    expect(html).toContain("Kim &#60;tiền&#62; · Size M");
    expect(html).not.toContain("<tiền>");
    expect(html).toContain(encodeURIComponent(`${window.location.origin}/qr/KT-001`));
  });
});
