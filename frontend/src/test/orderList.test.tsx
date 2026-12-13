import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { orderApi } from "@/features/orders/api/orderApi";
import { OrderListPage } from "@/features/orders/pages/OrderListPage";
import type { Order } from "@/features/orders/types";

const order: Order = {
  id: "cod-order", order_code: "PL-DEMO", status: "PENDING",
  shipping_fee: "25000.00", total_amount: "324000.00", details: [],
  recipient_name: "Khách thử", recipient_phone: "0912345678", shipping_address: "Quận 1",
  notes: "", created_at: "", updated_at: "",
  payment: { method: "CASH", status: "PENDING", can_resume: false, expired: false },
};

const page = (...data: Order[]) => ({ data, pagination: { next: null, previous: null } });

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter><OrderListPage /></MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true; });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false; });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("cancels a pending COD order only after confirmation and reloads the list", async () => {
  const list = vi.spyOn(orderApi, "list").mockResolvedValue(page(order));
  const cancelled: Order = { ...order, status: "CANCELLED" };
  const cancel = vi.spyOn(orderApi, "cancelOrder").mockImplementation(async () => {
    list.mockResolvedValue(page(cancelled));
    return cancelled;
  });
  renderPage();

  fireEvent.click(await screen.findByRole("button", { name: "Hủy đơn" }));
  expect(cancel).not.toHaveBeenCalled();
  const dialog = screen.getByRole("dialog", { name: "Xác nhận hủy đơn hàng" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận hủy đơn" }));

  await waitFor(() => expect(screen.queryByRole("button", { name: "Hủy đơn" })).not.toBeInTheDocument());
  expect(cancel.mock.calls[0][0]).toBe("cod-order");
  expect(list).toHaveBeenCalledTimes(2);
});

it("does not offer cancellation for VNPay orders or orders already being processed", async () => {
  vi.spyOn(orderApi, "list").mockResolvedValue(page(
    { ...order, id: "vnpay", order_code: "PL-VNPAY", payment: { ...order.payment!, method: "VNPAY" } },
    { ...order, id: "processing", order_code: "PL-PACK", status: "PROCESSING" },
  ));
  renderPage();
  expect(await screen.findByText("#PL-VNPAY")).toBeVisible();
  expect(screen.getByText("#PL-PACK")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Hủy đơn" })).not.toBeInTheDocument();
});

it("filters orders by the selected status tab", async () => {
  const list = vi.spyOn(orderApi, "list").mockResolvedValue(page());
  renderPage();
  expect(await screen.findByText("Chưa có đơn hàng nào")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Đã hủy" }));
  expect(await screen.findByText("Không có đơn hàng ở trạng thái này")).toBeVisible();
  expect(list.mock.lastCall?.[0]).toMatchObject({ page: 1, status: "CANCELLED" });
});
