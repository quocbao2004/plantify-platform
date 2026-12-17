import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QueryProvider } from "@/app/providers/QueryProvider";
import { AdminMaintenancePage } from "@/features/admin/pages/AdminMaintenancePage";
import { adminMaintenanceApi } from "@/features/admin/api/adminMaintenanceApi";
import { adminStaffApi } from "@/features/admin/api/adminStaffApi";
import { StaffTasksPage } from "@/features/staff/pages/StaffTasksPage";
import { staffTasksApi } from "@/features/staff/api/staffTasksApi";
import { AdminCreateUserModal } from "@/features/admin/components/AdminCreateUserModal";
import { ProofImageUploader } from "@/features/staff/components/ProofImageUploader";
import { LABELS } from "@/constants/labels";

vi.mock("@/services/notifications", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));

vi.mock("lucide-react", () => ({
  CalendarClock: () => null,
  CheckCircle2: () => null,
  Play: () => null,
  RefreshCw: () => null,
  Search: () => null,
  Sparkles: () => null,
  UserCheck: () => null,
  CalendarCheck: () => null,
  Truck: () => null,
  ChevronDown: () => null,
  ChevronLeft: () => null,
  ChevronRight: () => null,
  X: () => null,
  Sprout: () => null,
  AlertCircle: () => null,
  UploadCloud: () => null,
  Loader2: () => null,
  Trash2: () => null,
  ClipboardSignature: () => null,
  ClipboardList: () => null,
  PackageOpen: () => null,
}));

vi.mock("@/features/admin/api/adminMaintenanceApi", () => ({
  adminMaintenanceApi: {
    getTasks: vi.fn(),
    updateTask: vi.fn(),
    autoAssignTasks: vi.fn(),
    runScheduler: vi.fn(),
  },
}));

vi.mock("@/features/admin/api/adminStaffApi", () => ({
  adminStaffApi: {
    getStaffList: vi.fn(),
    updateStaff: vi.fn(),
  },
}));

vi.mock("@/features/staff/api/staffTasksApi", () => ({
  staffTasksApi: {
    getMyTasks: vi.fn(),
    getMyReport: vi.fn(),
    acceptShipment: vi.fn(),
    startDelivery: vi.fn(),
    submitPOD: vi.fn(),
    createHandover: vi.fn(),
    failDelivery: vi.fn(),
    startMaintenance: vi.fn(),
    completeMaintenance: vi.fn(),
    uploadImage: vi.fn(),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  if (typeof HTMLDialogElement !== "undefined") {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    });
  }
});

afterEach(cleanup);

describe("AdminMaintenancePage", () => {
  it("renders scheduled maintenance tasks and triggers auto-assign", async () => {
    vi.mocked(adminMaintenanceApi.getTasks).mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: "task-1",
          rental_contract: "contract-1",
          contract_code: "HD-001",
          delivery_address: "123 Nguyễn Huệ, Quận 1",
          recipient_name: "Anh Nam",
          recipient_phone: "0909111222",
          plant_names: ["Kim tiền"],
          plants: [],
          items: [],
          staff: null,
          staff_name: "",
          staff_phone: "",
          task_code: "MT-1234",
          task_type: "PERIODIC_CARE",
          title: "Chăm sóc định kỳ lần 1",
          scheduled_date: "2026-12-08T09:00:00Z",
          status: "SCHEDULED",
          health_status: "GOOD",
          reschedule_count: 0,
          created_at: "2026-12-07T08:00:00Z",
          updated_at: "2026-12-07T08:00:00Z",
        },
      ],
    });
    vi.mocked(adminStaffApi.getStaffList).mockResolvedValue([]);
    vi.mocked(adminMaintenanceApi.autoAssignTasks).mockResolvedValue({
      success: true,
      maintenance_processed: 1,
      maintenance_assigned: 1,
    });

    render(
      <MemoryRouter>
        <QueryProvider>
          <AdminMaintenancePage />
        </QueryProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText("MT-1234")).toBeDefined();

    fireEvent.click(screen.getByText(LABELS.admin.MAINTENANCE_ACTION_AUTO_ASSIGN));
    await waitFor(() => {
      expect(adminMaintenanceApi.autoAssignTasks).toHaveBeenCalledWith({ horizon_days: 7 });
    });
  });
});

describe("StaffTasksPage", () => {
  it("renders assigned shipments and switches to maintenance tab", async () => {
    vi.mocked(staffTasksApi.getMyTasks).mockResolvedValue({
      success: true,
      staff: {
        id: "staff-1",
        staff_code: "NV-001",
        is_available: true,
        max_daily_tasks: 8,
        service_areas: ["Quận 1"],
      },
      summary: {
        open_shipments: 1,
        pending_confirm_shipments: 0,
        open_maintenance: 1,
      },
      shipments: [
        {
          id: "ship-1",
          ship_code: "SHIP-001",
          order_code: "PL-100",
          status: "ASSIGNED",
          recipient_name: "Chị Lan",
          recipient_phone: "0909222333",
          delivery_address: "10 Lê Lợi, Quận 1",
          cod_amount: 0,
          cod_collected: 0,
          created_at: "2026-12-07T08:00:00Z",
          updated_at: "2026-12-07T08:00:00Z",
        },
      ],
      maintenance_tasks: [
        {
          id: "mt-1",
          rental_contract: "c-1",
          contract_code: "HD-009",
          delivery_address: "20 Pasteur, Quận 1",
          recipient_name: "Công ty XYZ",
          recipient_phone: "0909444555",
          plant_names: ["Bàng Singapore"],
          plants: [],
          items: [],
          task_code: "MT-999",
          task_type: "PERIODIC_CARE",
          title: "Chăm sóc định kỳ lần 1",
          scheduled_date: "2026-12-08T09:00:00Z",
          status: "SCHEDULED",
          health_status: "GOOD",
          reschedule_count: 0,
          created_at: "2026-12-07T08:00:00Z",
          updated_at: "2026-12-07T08:00:00Z",
        },
      ],
    });

    render(
      <MemoryRouter>
        <QueryProvider>
          <StaffTasksPage />
        </QueryProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/SHIP-001/)).toBeDefined();
    // Chưa nhận đơn thì chỉ có nút Nhận đơn, chưa được bắt đầu giao hay bàn giao.
    expect(screen.queryByRole("button", { name: "Bắt đầu giao" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Báo giao xong (POD)" })).toBeNull();
    vi.mocked(staffTasksApi.acceptShipment).mockResolvedValue({} as never);
    fireEvent.click(screen.getByRole("button", { name: "Nhận đơn" }));
    await waitFor(() => expect(staffTasksApi.acceptShipment).toHaveBeenCalledWith("ship-1"));

    fireEvent.click(screen.getByText(/Chăm sóc & Bảo trì/));
    expect(await screen.findByText(/MT-999/)).toBeDefined();
  });
});

describe("AdminCreateUserModal", () => {
  it("validates and submits new user payload", () => {
    const onSubmit = vi.fn();
    render(
      <AdminCreateUserModal
        open
        defaultRole="DELIVERY"
        roleOptions={[
          { value: "CUSTOMER", label: "Khách hàng" },
          { value: "DELIVERY", label: "Nhân viên giao hàng" },
        ]}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />
    );

    fireEvent.change(screen.getByPlaceholderText("email@plantify.vn"), {
      target: { value: "shipper2@plantify.vn" },
    });
    fireEvent.change(screen.getByPlaceholderText("Nguyễn Văn A"), {
      target: { value: "Trần Văn Giao" },
    });
    fireEvent.change(screen.getByPlaceholderText(LABELS.admin.ACCOUNTS_CREATE_PASSWORD_PLACEHOLDER), {
      target: { value: "Password123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: LABELS.admin.ACCOUNTS_CREATE_SUBMIT }));

    expect(onSubmit).toHaveBeenCalledWith({
      email: "shipper2@plantify.vn",
      full_name: "Trần Văn Giao",
      phone: undefined,
      password: "Password123!",
      role: "DELIVERY",
      is_active: true,
    });
  });
});

describe("StaffTasksPage rental handover", () => {
  it("asks for a photo of every plant before sending the record to the customer", async () => {
    vi.mocked(staffTasksApi.getMyTasks).mockResolvedValue({
      success: true,
      staff: { id: "staff-1", staff_code: "NV-001", is_available: true, max_daily_tasks: 8, service_areas: [] },
      summary: { open_shipments: 1, pending_confirm_shipments: 0, open_maintenance: 0 },
      shipments: [
        {
          id: "ship-2",
          ship_code: "SHIP-002",
          order_code: "RO-1",
          ship_type: "DELIVERY",
          status: "SHIPPING",
          recipient_name: "Chị Lan",
          recipient_phone: "0909222333",
          delivery_address: "10 Lê Lợi, Quận 1",
          cod_amount: 0,
          cod_collected: 0,
          handover_assets: [
            { id: "a1", asset_code: "KT-1", plant_name: "Kim tiền", size: "M" },
            { id: "a2", asset_code: "KT-2", plant_name: "Kim tiền", size: "M" },
          ],
          created_at: "2026-12-07T08:00:00Z",
          updated_at: "2026-12-07T08:00:00Z",
        },
      ],
      maintenance_tasks: [],
    });
    vi.mocked(staffTasksApi.uploadImage).mockImplementation(async (file: File) => ({
      url: `http://img/${file.name === "a1.jpg" ? "kt-1" : "kt-2"}.jpg`,
    }));
    vi.mocked(staffTasksApi.createHandover).mockResolvedValue(undefined);

    // Client riêng để không dùng lại danh sách việc của test trước.
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <StaffTasksPage />
        </QueryClientProvider>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole("button", { name: "Lập biên bản bàn giao" }));
    expect(screen.queryByRole("button", { name: "Báo giao xong (POD)" })).toBeNull();
    const send = screen.getByRole("button", { name: "Gửi biên bản cho khách" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);

    for (const id of ["a1", "a2"]) {
      const input = document.getElementById(`handover-${id}`) as HTMLInputElement;
      fireEvent.change(input, { target: { files: [new File(["img"], `${id}.jpg`, { type: "image/jpeg" })] } });
      await waitFor(() => expect(staffTasksApi.uploadImage).toHaveBeenCalledTimes(id === "a1" ? 1 : 2));
    }
    await waitFor(() => expect(send.disabled).toBe(false));
    fireEvent.click(send);
    await waitFor(() =>
      expect(vi.mocked(staffTasksApi.createHandover).mock.calls[0]).toEqual([
        "ship-2",
        { photos: { a1: "http://img/kt-1.jpg", a2: "http://img/kt-2.jpg" }, notes: "" },
      ])
    );
  });
});

describe("StaffTasksPage failed delivery", () => {
  it("reports why the plants could not be handed over", async () => {
    vi.mocked(staffTasksApi.getMyTasks).mockResolvedValue({
      success: true,
      staff: { id: "staff-1", staff_code: "NV-001", is_available: true, max_daily_tasks: 8, service_areas: [] },
      summary: { open_shipments: 1, pending_confirm_shipments: 0, open_maintenance: 0 },
      shipments: [
        {
          id: "ship-3",
          ship_code: "SHIP-003",
          order_code: "RO-1",
          ship_type: "DELIVERY",
          status: "SHIPPING",
          recipient_name: "Chị Lan",
          recipient_phone: "0909222333",
          delivery_address: "10 Lê Lợi, Quận 1",
          cod_amount: 0,
          cod_collected: 0,
          handover_assets: [{ id: "a1", asset_code: "KT-1", plant_name: "Kim tiền", size: "M" }],
          created_at: "2026-12-07T08:00:00Z",
          updated_at: "2026-12-07T08:00:00Z",
        },
      ],
      maintenance_tasks: [],
    });
    vi.mocked(staffTasksApi.failDelivery).mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <StaffTasksPage />
        </QueryClientProvider>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole("button", { name: "Giao không thành" }));
    fireEvent.change(screen.getByLabelText("Lý do"), { target: { value: "OTHER" } });
    const submit = screen.getByRole("button", { name: "Xác nhận giao không thành" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Ghi chú/), { target: { value: "Cổng khóa" } });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(vi.mocked(staffTasksApi.failDelivery).mock.calls[0]).toEqual([
        "ship-3",
        { reason: "OTHER", note: "Cổng khóa" },
      ])
    );
  });
});

describe("ProofImageUploader", () => {
  it("uploads image file from device and passes returned url", async () => {
    vi.mocked(staffTasksApi.uploadImage).mockResolvedValue({
      url: "http://localhost:8001/media/plants/pod.jpg",
      relative_url: "/media/plants/pod.jpg",
    });
    const onChange = vi.fn();

    render(
      <ProofImageUploader
        id="test-pod-upload"
        label="Ảnh bằng chứng giao cây (POD)"
        value=""
        onChange={onChange}
      />
    );

    const input = document.getElementById("test-pod-upload") as HTMLInputElement;
    const file = new File(["img"], "pod.jpg", { type: "image/jpeg" });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(staffTasksApi.uploadImage).toHaveBeenCalledWith(file);
      expect(onChange).toHaveBeenCalledWith("http://localhost:8001/media/plants/pod.jpg");
    });
  });
});

describe("StaffTasksPage trip actions", () => {
  const baseShipment = {
    id: "ship-9",
    ship_code: "SHIP-009",
    order_code: "HD-009",
    recipient_name: "Chị Mai",
    recipient_phone: "0909000999",
    delivery_address: "5 Hai Bà Trưng, Quận 1",
    cod_amount: 0,
    cod_collected: 0,
    created_at: "2026-12-07T08:00:00Z",
    updated_at: "2026-12-07T08:00:00Z",
  };
  const renderWith = (shipment: Record<string, unknown>, tasks: Record<string, unknown>[] = []) => {
    vi.mocked(staffTasksApi.getMyTasks).mockResolvedValue({
      success: true,
      staff: { id: "s", staff_code: "NV", is_available: true, max_daily_tasks: 8, service_areas: [] },
      summary: { open_shipments: 1, pending_confirm_shipments: 0, waiting_customer_shipments: 2, open_maintenance: 0 },
      shipments: [{ ...baseShipment, ...shipment }],
      maintenance_tasks: tasks,
    } as never);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <StaffTasksPage />
        </QueryClientProvider>
      </MemoryRouter>
    );
  };

  it("names a recall trip and starts it only after it was taken, on its day", async () => {
    const today = new Date().toISOString();
    renderWith({ status: "ASSIGNED", is_accepted: true, ship_type: "RETURN", scheduled_date: today, return_assets: [] });
    expect(await screen.findByText("Thu hồi cây")).toBeDefined();
    expect(screen.getByRole("button", { name: "Bắt đầu thu hồi" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Lập biên bản thu hồi" })).toBeNull();
    expect(screen.getByText("Chờ khách xác nhận").nextElementSibling?.textContent).toBe("2");
  });

  it("waits for the delivery day before the trip can start", async () => {
    const later = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();
    renderWith({ status: "ASSIGNED", is_accepted: true, ship_type: "DELIVERY", scheduled_date: later, handover_assets: [{ id: "a" }] });
    const button = (await screen.findByRole("button", { name: /Làm từ ngày/ })) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it("holds a periodic care visit until its day", async () => {
    const later = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();
    renderWith({ status: "DELIVERED" }, [
      {
        id: "mt-2", rental_contract: "c", contract_code: "HD-2", task_code: "MT-2", task_type: "PERIODIC_CARE",
        title: "Chăm sóc định kỳ", scheduled_date: later, status: "SCHEDULED", health_status: "GOOD",
        reschedule_count: 0, plants: [], items: [], plant_names: [], created_at: later, updated_at: later,
      },
    ]);
    fireEvent.click(await screen.findByText(/Chăm sóc & Bảo trì/));
    expect(await screen.findByText(/Làm từ ngày/)).toBeDefined();
    expect(screen.queryByRole("button", { name: "Bắt đầu chăm sóc" })).toBeNull();
  });

  it("shows the work report for the chosen period", async () => {
    vi.mocked(staffTasksApi.getMyReport).mockResolvedValue({
      period: "today", start: "2026-12-17", end: "2026-12-17",
      summary: {
        deliveries: 1, recalls: 0, replacements: 0, failed_deliveries: 0, care_visits: 1,
        plants_checked: 2, plants_good: 2, plants_need_care: 0, plants_damaged: 0,
      },
      rows: [
        { kind: "SHIPMENT", code: "SHIP-009", type: "DELIVERY", type_display: "Giao cây thuê ban đầu",
          reference: "HD-009", customer: "Chị Mai", done_at: "2026-12-17T03:00:00Z", result: "Giao thành công", failed: false },
      ],
    });
    renderWith({ status: "DELIVERED" });
    fireEvent.click(await screen.findByText("Báo cáo công việc"));
    expect(await screen.findByText("Giao cây thuê ban đầu")).toBeDefined();
    expect(screen.getByText(/2 cây đã kiểm/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "7 ngày qua" }));
    await waitFor(() => expect(staffTasksApi.getMyReport).toHaveBeenCalledWith("7d"));
  });
});
