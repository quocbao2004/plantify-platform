import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AdminMaintenanceTask } from "@/features/admin/types";
import { scannedCode, StaffCompleteCareModal } from "@/features/staff/components/StaffCompleteCareModal";
import { staffTasksApi } from "@/features/staff/api/staffTasksApi";
import { LABELS } from "@/constants/labels";

vi.mock("lucide-react", () => ({
  X: () => null,
  UploadCloud: () => null,
  Loader2: () => null,
  Trash2: () => null,
  ChevronDown: () => null,
}));

vi.mock("@/features/staff/api/staffTasksApi", () => ({
  staffTasksApi: { checkPlant: vi.fn(), uploadImage: vi.fn() },
}));

const T = LABELS.staff;

const task: AdminMaintenanceTask = {
  id: "mt-1",
  rental_contract: "c-1",
  contract_code: "HD-001",
  delivery_address: "12 Võ Văn Tần, Quận 3",
  recipient_name: "Anh Bình",
  recipient_phone: "0901234567",
  plant_names: ["Kim tiền"],
  plants: [
    { asset: "a-0", asset_code: "KT-0", plant_name: "Kim tiền", size: "M" },
    { asset: "a-1", asset_code: "KT-1", plant_name: "Kim tiền", size: "M" },
  ],
  items: [
    {
      id: "i-0",
      asset: "a-0",
      asset_code: "KT-0",
      health_status: "GOOD",
      photo: "https://img.example/kt-0.jpg",
      notes: "",
      updated_at: "2026-12-16T08:00:00Z",
    },
  ],
  task_code: "MT-1",
  task_type: "PERIODIC_CARE",
  title: "Chăm sóc định kỳ lần 1",
  scheduled_date: "2026-12-16T09:00:00Z",
  status: "IN_PROGRESS",
  health_status: "GOOD",
  reschedule_count: 0,
  created_at: "2026-12-16T08:00:00Z",
  updated_at: "2026-12-16T08:00:00Z",
};

function renderModal(onSubmit = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <StaffCompleteCareModal task={task} open onClose={vi.fn()} onSubmit={onSubmit} />
    </QueryClientProvider>,
  );
  return onSubmit;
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

describe("Phiếu chăm sóc từng cây", () => {
  it("đọc được mã cây từ link QR", () => {
    expect(scannedCode("https://plantify.vn/qr/KT-0?src=print")).toBe("KT-0");
    expect(scannedCode("  kt-1 ")).toBe("kt-1");
  });

  it("chưa kiểm đủ cây thì chưa hoàn thành được", () => {
    renderModal();
    expect(screen.getByText(T.CARE_PROGRESS(1, 2))).toBeTruthy();
    expect(screen.getByText(T.CARE_ALL_REQUIRED)).toBeTruthy();
    expect(screen.getByRole("button", { name: T.ACTION_COMPLETE_CARE }).hasAttribute("disabled")).toBe(true);
  });

  it("báo lỗi khi quét cây không thuộc hợp đồng", () => {
    renderModal();
    fireEvent.change(screen.getByLabelText(T.CARE_SCAN_LABEL), { target: { value: "KT-9" } });
    fireEvent.click(screen.getByRole("button", { name: T.CARE_SCAN_BUTTON }));
    expect(screen.getByText(T.CARE_UNKNOWN_CODE("KT-9"))).toBeTruthy();
  });

  it("quét link QR của cây chưa kiểm thì mở form đánh giá, chưa có ảnh thì chưa lưu được", () => {
    renderModal();

    fireEvent.change(screen.getByLabelText(T.CARE_SCAN_LABEL), { target: { value: "http://x/qr/kt-1" } });
    fireEvent.click(screen.getByRole("button", { name: T.CARE_SCAN_BUTTON }));
    expect(screen.getByText(T.CARE_PLANT_TITLE("KT-1", "Kim tiền"))).toBeTruthy();
    expect(screen.getByRole("button", { name: T.CARE_SAVE_PLANT }).hasAttribute("disabled")).toBe(true);
  });

  it("gửi đánh giá cây đã có ảnh và hoàn thành lượt", async () => {
    vi.mocked(staffTasksApi.checkPlant).mockResolvedValue({
      ...task,
      items: [...task.items, { ...task.items[0], id: "i-1", asset: "a-1", asset_code: "KT-1" }],
    });
    const onSubmit = renderModal();

    // Chọn lại cây KT-0 (đã có ảnh) để sửa đánh giá.
    fireEvent.click(screen.getByText("KT-0"));
    fireEvent.change(screen.getByLabelText(T.CARE_HEALTH), { target: { value: "DAMAGED" } });
    fireEvent.click(screen.getByRole("button", { name: T.CARE_SAVE_PLANT }));

    await waitFor(() =>
      expect(staffTasksApi.checkPlant).toHaveBeenCalledWith("mt-1", {
        code: "KT-0",
        health_status: "DAMAGED",
        photo: "https://img.example/kt-0.jpg",
        notes: "",
      }),
    );
    await waitFor(() => expect(screen.getByText(T.CARE_PROGRESS(2, 2))).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: T.ACTION_COMPLETE_CARE }));
    expect(onSubmit).toHaveBeenCalledWith("mt-1", { notes: undefined });
  });
});
