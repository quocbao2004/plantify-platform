import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryProvider } from "@/app/providers/QueryProvider";
import { AdminPlantFormModal } from "@/features/admin/components/AdminPlantFormModal";
import { AdminPlantDetailModal } from "@/features/admin/components/AdminPlantDetailModal";
import { LABELS } from "@/constants/labels";
import { adminAssetsApi } from "@/features/admin/api/adminAssetsApi";
import type { AdminPlant } from "@/features/admin/types";

vi.mock("@/services/notifications", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
});

vi.mock("@/features/admin/api/adminAssetsApi", () => ({
  adminAssetsApi: {
    getAssets: vi.fn().mockResolvedValue({ count: 0, next: null, previous: null, results: [] }),
  },
}));

afterEach(cleanup);

const T = LABELS.admin;

const pilea: AdminPlant = {
  id: "plant-1",
  name: "Cây đồng tiền Pilea",
  slug: "cay-dong-tien-pilea",
  category: "cat-1",
  service_type: "RENT_ONLY",
  is_active: true,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  // API trả size mới nhất trước; form phải xếp lại S trước M.
  details: [
    { id: "d-m", sku: "PILEA-M", size: "M", height: "30.00", sale_price: "159000.00", rental_price: "0.00", stock_quantity: 11, assets_count: 11, available_assets_count: 9, status: "AVAILABLE" },
    { id: "d-s", sku: "PILEA-S", size: "S", height: null, sale_price: "129000.00", rental_price: "45000.00", stock_quantity: 3, assets_count: 3, available_assets_count: 3, status: "AVAILABLE" },
  ],
};

const renderForm = (onSubmit = vi.fn(), plant: AdminPlant | null = pilea) => {
  render(
    <QueryProvider>
      <AdminPlantFormModal
        plant={plant}
        categories={[{ id: "cat-1", name: "Cây để bàn", slug: "cay-de-ban", is_active: true }]}
        open
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />
    </QueryProvider>,
  );
  return onSubmit;
};

const rows = () => screen.getAllByTestId("plant-variant-row");
const submit = () => fireEvent.click(screen.getByRole("button", { name: T.PLANTS_FORM_SAVE }));

describe("AdminPlantFormModal sizes", () => {
  it("lets each size keep its own price and stock, and adds a new size", () => {
    const onSubmit = renderForm();

    expect(rows()).toHaveLength(2);
    const [small, medium] = rows();
    expect(within(small).getByLabelText(T.PLANTS_VARIANTS_SIZE)).toHaveValue("S");
    expect(within(medium).getByLabelText(T.PLANTS_VARIANTS_PLANT_VALUE)).toHaveValue("159.000");

    fireEvent.change(within(small).getByLabelText(T.PLANTS_VARIANTS_RENTAL_PRICE), { target: { value: "30000" } });
    fireEvent.change(within(medium).getByLabelText(T.PLANTS_VARIANTS_RENTAL_PRICE), { target: { value: "45.000" } });
    fireEvent.change(within(medium).getByLabelText(T.PLANTS_VARIANTS_STOCK), { target: { value: "8" } });
    expect(within(small).getByLabelText(T.PLANTS_VARIANTS_RENTAL_PRICE)).toHaveValue("30.000");

    fireEvent.click(screen.getByRole("button", { name: T.PLANTS_VARIANTS_ADD }));
    const large = rows()[2];
    expect(within(large).getByLabelText(T.PLANTS_VARIANTS_SIZE)).toHaveValue("L");
    fireEvent.change(within(large).getByLabelText(T.PLANTS_VARIANTS_RENTAL_PRICE), { target: { value: "65000" } });

    submit();

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].variant_items).toEqual([
      { id: "d-s", size: "S", height: null, sale_price: 129000, rental_price: 30000, stock_quantity: 3 },
      { id: "d-m", size: "M", height: 30, sale_price: 159000, rental_price: 45000, stock_quantity: 8 },
      { size: "L", height: null, sale_price: 0, rental_price: 65000, stock_quantity: 1 },
    ]);
  });

  it("removes a size but never the last one", () => {
    const onSubmit = renderForm();

    fireEvent.click(screen.getByRole("button", { name: T.PLANTS_VARIANTS_REMOVE("S") }));
    expect(rows()).toHaveLength(1);
    expect(screen.getByRole("button", { name: T.PLANTS_VARIANTS_REMOVE("M") })).toBeDisabled();

    submit();
    expect(onSubmit.mock.calls[0][0].variant_items.map((v: { id?: string }) => v.id)).toEqual(["d-m"]);
  });

  it("starts a new plant with one size M and blocks duplicate sizes", () => {
    const onSubmit = renderForm(vi.fn(), null);
    fireEvent.change(screen.getByLabelText(T.PLANTS_FORM_NAME, { exact: false }), { target: { value: "Kim tiền" } });

    expect(rows()).toHaveLength(1);
    expect(within(rows()[0]).getByLabelText(T.PLANTS_VARIANTS_SIZE)).toHaveValue("M");

    fireEvent.click(screen.getByRole("button", { name: T.PLANTS_VARIANTS_ADD }));
    fireEvent.change(within(rows()[1]).getByLabelText(T.PLANTS_VARIANTS_SIZE), { target: { value: "" } });
    submit();

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(T.PLANTS_VARIANTS_ERROR_SIZE_REQUIRED)).toBeInTheDocument();
  });
});

describe("AdminPlantDetailModal sizes", () => {
  it("shows price, rent and stock for every size and flags a missing rental price", () => {
    render(
      <QueryProvider>
        <AdminPlantDetailModal plant={pilea} open onClose={vi.fn()} onEdit={vi.fn()} />
      </QueryProvider>,
    );

    const [small, medium] = screen.getAllByTestId("plant-detail-size-row");
    expect(small).toHaveTextContent("Size S");
    expect(small).toHaveTextContent(/129\.000/);
    expect(small).toHaveTextContent(/45\.000/);
    expect(small).toHaveTextContent(T.PLANTS_VARIANTS_ASSETS_READY(3, 3));
    expect(medium).toHaveTextContent("Size M");
    expect(medium).toHaveTextContent("30 cm");
    expect(medium).toHaveTextContent(/159\.000/);
    expect(within(medium).getByText(T.PLANTS_VARIANTS_NO_RENTAL_PRICE)).toBeInTheDocument();
    expect(medium).toHaveTextContent(T.PLANTS_VARIANTS_ASSETS_READY(9, 11));
    expect(screen.getByText(T.PLANTS_VARIANTS_PLANT_VALUE)).toBeInTheDocument();
  });
});

describe("AdminPlantDetailModal asset filters", () => {
  it("filters the plant codes by size and says when nothing matches", async () => {
    const getAssets = vi.mocked(adminAssetsApi.getAssets);
    render(
      <QueryProvider>
        <AdminPlantDetailModal plant={pilea} open onClose={vi.fn()} onEdit={vi.fn()} />
      </QueryProvider>,
    );

    await waitFor(() => expect(getAssets).toHaveBeenCalled());
    expect(await screen.findByText(T.ASSETS_EMPTY_TITLE)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(T.ASSETS_COL_SIZE), { target: { value: "d-s" } });

    await waitFor(() =>
      expect(getAssets).toHaveBeenLastCalledWith(expect.objectContaining({ plant_id: "plant-1", detail_id: "d-s", page: 1 })),
    );
    expect(await screen.findByText(T.ASSETS_EMPTY_FILTERED)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: T.ASSETS_CLEAR_FILTERS }));
    expect(screen.getByLabelText(T.ASSETS_COL_SIZE)).toHaveValue("ALL");
    expect(await screen.findByText(T.ASSETS_EMPTY_TITLE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: T.ASSETS_CLEAR_FILTERS })).not.toBeInTheDocument();
  });
});
