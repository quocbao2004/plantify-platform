import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminWorkSchedulePage } from "@/features/admin/pages/AdminWorkSchedulePage";
import { adminStaffApi } from "@/features/admin/api/adminStaffApi";
import { StaffWorkSchedule } from "@/features/staff/components/StaffWorkSchedule";
import { staffTasksApi } from "@/features/staff/api/staffTasksApi";
import type { ScheduleItem, TeamWeekSchedule } from "@/features/staff/types/schedule";
import { addDays, weekdayLabel } from "@/features/staff/utils/schedule";

const base = { reference: "HD-1", customer: "Anh Minh", phone: "0909888777", address: "1 Lê Lợi, Quận 1" };
const items: ScheduleItem[] = [
  { ...base, id: "c1", kind: "CARE", code: "MT-1", type: "PERIODIC_CARE", status: "SCHEDULED", staff: "s1", date: "2026-12-28", time: "09:00", overdue: true, editable: true },
  { ...base, id: "p1", kind: "SHIPMENT", code: "SHIP-1", type: "PURCHASE", status: "ASSIGNED", staff: "s1", date: "2026-12-30", time: null, overdue: false, editable: true },
  { ...base, id: "r1", kind: "SHIPMENT", code: "SHIP-2", type: "RETURN", status: "PENDING", staff: null, date: "2027-01-01", time: "13:30", overdue: false, editable: true, area_staff: ["s1"] },
];
const week: TeamWeekSchedule = {
  start: "2026-12-28",
  end: "2027-01-03",
  today: "2026-12-30",
  days: Array.from({ length: 7 }, (_, offset) => addDays("2026-12-28", offset)),
  items,
  staff: [
    { id: "s1", staff_code: "NV-1", name: "Lan", is_available: true, max_daily_tasks: 1, service_areas: ["Quận 1"] },
    { id: "s2", staff_code: "NV-2", name: "Hùng", is_available: false, max_daily_tasks: 8, service_areas: [] },
  ],
};

const show = (ui: React.ReactElement) =>
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute("open", ""); });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute("open"); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("schedule dates", () => {
  it("adds days across a year end and names the weekday", () => {
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
    expect(addDays("2026-03-02", -7)).toBe("2026-02-23");
    expect(weekdayLabel("2026-12-28")).toBe("Thứ Hai");
    expect(weekdayLabel("2027-01-03")).toBe("Chủ nhật");
  });
});

describe("AdminWorkSchedulePage", () => {
  it("puts each job in its staff member's row and lists unassigned jobs", async () => {
    vi.spyOn(adminStaffApi, "getWorkSchedule").mockResolvedValue(week);
    show(<AdminWorkSchedulePage />);

    const lan = (await screen.findByRole("rowheader", { name: /Lan/ })).closest("tr")!;
    const cells = within(lan).getAllByRole("cell");
    expect(cells).toHaveLength(7);
    expect(cells[0].textContent).toContain("Chăm sóc định kỳ");
    expect(cells[0].textContent).toContain("Trễ hẹn");
    expect(cells[0].textContent).toContain("1/1 việc · Đã đủ · 1 trễ hẹn");
    expect(cells[2].textContent).toContain("Trong ngày");

    const unassigned = screen.getByRole("region", { name: "1 việc chưa có người làm" });
    expect(unassigned.textContent).toContain("Thứ Sáu, 01/01");
    expect(unassigned.textContent).toContain("Thu hồi cây");
    expect(screen.getByRole("rowheader", { name: /Hùng/ }).textContent).toContain("Đang tạm ngừng nhận việc");
  });

  it("opens the details of a job", async () => {
    vi.spyOn(adminStaffApi, "getWorkSchedule").mockResolvedValue(week);
    show(<AdminWorkSchedulePage />);
    fireEvent.click(await screen.findByRole("button", { name: /Thu hồi cây/ }));
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("SHIP-2");
    expect(dialog.textContent).toContain("0909888777");
    expect(within(dialog).getByRole("link", { name: /Vận chuyển/ }).getAttribute("href")).toBe("/admin/shipping");
  });

  it("saves only what the admin changed", async () => {
    vi.spyOn(adminStaffApi, "getWorkSchedule").mockResolvedValue(week);
    const plan = vi.spyOn(adminStaffApi, "planJob").mockResolvedValue();
    show(<AdminWorkSchedulePage />);
    fireEvent.click(await screen.findByRole("button", { name: /Thu hồi cây/ }));
    const save = screen.getByRole("button", { name: "Lưu phân công" });
    expect(save).toHaveProperty("disabled", true);

    const lan = screen.getByRole("radio", { name: /Lan/ });
    expect(lan.closest("label")!.textContent).toContain("0/1 việc hôm đó · Đúng khu vực");
    expect(screen.getByRole("radio", { name: /Hùng/ })).toHaveProperty("disabled", true);
    fireEvent.click(lan);
    fireEvent.change(screen.getByLabelText("Ngày hẹn"), { target: { value: "2026-12-28" } });
    expect(lan.closest("label")!.textContent).toContain("1/1 việc hôm đó · Đã đủ");
    fireEvent.click(save);

    await waitFor(() => expect(plan).toHaveBeenCalledWith(expect.objectContaining({ id: "r1" }), { staff: "s1", date: "2026-12-28" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("keeps the panel open when saving fails", async () => {
    vi.spyOn(adminStaffApi, "getWorkSchedule").mockResolvedValue(week);
    const plan = vi.spyOn(adminStaffApi, "planJob").mockRejectedValue(new Error("409"));
    show(<AdminWorkSchedulePage />);
    fireEvent.click(await screen.findByRole("button", { name: /Thu hồi cây/ }));
    fireEvent.click(screen.getByRole("radio", { name: /Lan/ }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu phân công" }));
    await waitFor(() => expect(plan).toHaveBeenCalled());
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("does not offer changes to a job that has started", async () => {
    vi.spyOn(adminStaffApi, "getWorkSchedule").mockResolvedValue({
      ...week,
      items: [{ ...items[1], status: "SHIPPING", editable: false } as ScheduleItem],
    });
    show(<AdminWorkSchedulePage />);
    fireEvent.click(await screen.findByRole("button", { name: /Giao đơn mua/ }));
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.getByRole("dialog").textContent).toContain("không đổi người và ngày giờ được nữa");
  });

  it("assigns the week's unassigned jobs automatically", async () => {
    vi.spyOn(adminStaffApi, "getWorkSchedule").mockResolvedValue(week);
    const auto = vi.spyOn(adminStaffApi, "autoAssignWeek").mockResolvedValue({ processed_count: 1, assigned_count: 1 });
    show(<AdminWorkSchedulePage />);
    fireEvent.click(await screen.findByRole("button", { name: "Phân công tự động" }));
    await waitFor(() => expect(auto.mock.calls[0][0]).toBe("2026-12-28"));
  });

  it("keeps every job of a crowded day in one cell and counts the overdue ones on top", async () => {
    const crowd = Array.from({ length: 6 }, (_, index) => ({ ...items[0], id: `c${index}`, customer: `Khách ${index}`, overdue: index > 3 }));
    vi.spyOn(adminStaffApi, "getWorkSchedule").mockResolvedValue({ ...week, items: crowd });
    show(<AdminWorkSchedulePage />);
    const cell = (await screen.findByText("Khách 5")).closest("td")!;
    expect(within(cell).getAllByRole("button")).toHaveLength(6);
    expect(cell.textContent).toContain("6/1 việc · Đã đủ · 2 trễ hẹn");
  });

  it("moves between weeks", async () => {
    const get = vi.spyOn(adminStaffApi, "getWorkSchedule").mockResolvedValue(week);
    show(<AdminWorkSchedulePage />);
    fireEvent.click(await screen.findByRole("button", { name: "Tuần sau" }));
    await waitFor(() => expect(get).toHaveBeenLastCalledWith("2027-01-04"));
    expect(screen.getByRole("button", { name: "Tuần này" })).toHaveProperty("disabled", true);
  });
});

describe("StaffWorkSchedule", () => {
  it("puts each job under its day and part of the day", async () => {
    vi.spyOn(staffTasksApi, "getMySchedule").mockResolvedValue({ ...week, items: items.slice(0, 2) });
    show(<StaffWorkSchedule />);
    const monday = (await screen.findByRole("rowheader", { name: /Thứ Hai/ })).closest("tr")!;
    expect(within(monday).getAllByRole("cell").map((cell) => cell.textContent!.includes("MT-1"))).toEqual([true, false, false]);
    const today = screen.getByRole("rowheader", { name: /Hôm nay/ }).closest("tr")!;
    expect(within(today).getAllByRole("cell").map((cell) => cell.textContent!.includes("SHIP-1"))).toEqual([false, false, true]);
    expect(screen.getAllByRole("rowheader", { name: /Không có việc/ })).toHaveLength(5);
    expect(screen.getByText("Hôm nay có 1 việc.", { exact: false }).textContent).toContain("1 việc trễ hẹn trong tuần.");
  });

  it("opens today on a phone and switches day on tap", async () => {
    vi.spyOn(staffTasksApi, "getMySchedule").mockResolvedValue({ ...week, items: items.slice(0, 2) });
    show(<StaffWorkSchedule />);
    expect((await screen.findByRole("heading", { level: 3 })).textContent).toBe("Thứ Tư, 30/12 · Hôm nay");
    fireEvent.click(screen.getByRole("button", { name: "Thứ Hai 28/12, 1 việc" }));
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("Thứ Hai, 28/12");
  });
});
