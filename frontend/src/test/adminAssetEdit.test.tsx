import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryProvider } from "@/app/providers/QueryProvider";
import { AdminPlantAssetEditModal } from "@/features/admin/components/AdminPlantAssetEditModal";
import { adminAssetsApi } from "@/features/admin/api/adminAssetsApi";
import { LABELS } from "@/constants/labels";
import type { AdminPlantAsset } from "@/features/admin/types";

vi.mock("@/services/notifications", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));
vi.mock("@/features/admin/api/adminAssetsApi", () => ({
  adminAssetsApi: { updateAsset: vi.fn() },
}));

const T = LABELS.admin;
const update = vi.mocked(adminAssetsApi.updateAsset);

const asset = (overrides: Partial<AdminPlantAsset> = {}): AdminPlantAsset => ({
  id: "a-1",
  plant_detail: "d-m",
  plant_id: "p-1",
  plant_name: "Lưỡi hổ",
  size: "M",
  sku: "LH-M",
  asset_code: "LHDNT-0001",
  status: "AVAILABLE",
  health_condition: "EXCELLENT",
  current_location: "Kho trung tâm",
  notes: "",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  ...overrides,
} as AdminPlantAsset);

const sizes = [{ id: "d-s", size: "S" }, { id: "d-m", size: "M" }];

const renderModal = (value: AdminPlantAsset, onClose = vi.fn()) => {
  render(
    <QueryProvider>
      <AdminPlantAssetEditModal asset={value} sizes={sizes} onClose={onClose} />
    </QueryProvider>,
  );
  return onClose;
};

beforeEach(() => {
  vi.clearAllMocks();
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
  update.mockResolvedValue(asset());
});
afterEach(cleanup);

describe("AdminPlantAssetEditModal", () => {
  it("sends only the fields that changed", async () => {
    const onClose = renderModal(asset());

    fireEvent.change(screen.getByLabelText(T.ASSETS_COL_SIZE), { target: { value: "d-s" } });
    fireEvent.change(screen.getByLabelText(T.ASSETS_COL_STATUS), { target: { value: "MAINTENANCE" } });
    fireEvent.change(screen.getByLabelText(T.ASSETS_COL_HEALTH), { target: { value: "NEEDS_CARE" } });
    fireEvent.change(screen.getByLabelText(T.ASSETS_COL_LOCATION), { target: { value: " Nhà kính B " } });
    fireEvent.click(screen.getByRole("button", { name: T.ASSETS_EDIT_SAVE }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(update).toHaveBeenCalledWith("a-1", {
      plant_detail: "d-s",
      status: "MAINTENANCE",
      health_condition: "NEEDS_CARE",
      current_location: "Nhà kính B",
    });
  });

  it("locks status and size while the plant is rented but keeps notes editable", async () => {
    renderModal(asset({ status: "RENTED" }));

    expect(screen.getByLabelText(T.ASSETS_COL_STATUS)).toBeDisabled();
    expect(screen.getByLabelText(T.ASSETS_COL_SIZE)).toBeDisabled();
    expect(screen.getByText(T.ASSETS_EDIT_STATUS_LOCKED)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(T.ASSETS_EDIT_NOTES), { target: { value: "Khách báo lá héo" } });
    fireEvent.click(screen.getByRole("button", { name: T.ASSETS_EDIT_SAVE }));

    await waitFor(() => expect(update).toHaveBeenCalledWith("a-1", { notes: "Khách báo lá héo" }));
  });
});
