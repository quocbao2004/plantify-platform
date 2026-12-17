import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { GroupedNavCommon, type GroupedNavGroup } from "@/components/common/GroupedNavCommon";
import { findActiveSidebarItem } from "@/features/admin/constants/navigation";

const KEY = "test.sidebar";

const groups = (active = "", badges: Record<string, number> = {}): GroupedNavGroup[] => [
  { key: "overview", label: "Tổng quan", flat: true, items: [{ key: "overview", label: "Tổng quan", to: "/admin", icon: null, active: active === "overview" }] },
  {
    key: "rentals",
    label: "Cho thuê cây",
    items: [
      { key: "rentals", label: "Đơn thuê", to: "/admin/rentals", icon: null, active: active === "rentals", badge: badges.rentals },
      { key: "damage", label: "Hư hỏng & Đổi cây", to: "/admin/damage", icon: null, active: active === "damage", badge: badges.damage },
    ],
  },
  {
    key: "sales",
    label: "Bán hàng",
    items: [{ key: "orders", label: "Đơn hàng", to: "/admin/orders", icon: null, active: active === "orders" }],
  },
];

const show = (props: Parameters<typeof GroupedNavCommon>[0]) =>
  render(
    <MemoryRouter>
      <GroupedNavCommon storageKey={KEY} {...props} />
    </MemoryRouter>,
  );

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe("findActiveSidebarItem", () => {
  it("picks the longest matching path", () => {
    expect(findActiveSidebarItem("/admin/contracts/templates/abc", "")).toBe("contractTemplates");
    expect(findActiveSidebarItem("/admin/contracts/123", "")).toBe("contracts");
    expect(findActiveSidebarItem("/admin", "")).toBe("overview");
    expect(findActiveSidebarItem("/admin/unknown", "")).toBeNull();
  });

  it("tells customers and staff apart by tab", () => {
    expect(findActiveSidebarItem("/admin/accounts", "")).toBe("accounts");
    expect(findActiveSidebarItem("/admin/accounts", "?tab=customers")).toBe("accounts");
    expect(findActiveSidebarItem("/admin/accounts", "?tab=staff")).toBe("staff");
  });
});

describe("GroupedNavCommon", () => {
  it("opens only the group of the current page", () => {
    show({ groups: groups("damage") });
    expect(screen.getByRole("button", { name: /Cho thuê cây/ }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: /Bán hàng/ }).getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByRole("link", { name: /Hư hỏng/ }).getAttribute("aria-current")).toBe("page");
    expect(screen.queryByRole("link", { name: "Đơn hàng" })).toBeNull();
  });

  it("sums pending work on a closed group and remembers what was opened", () => {
    const { unmount } = show({ groups: groups("overview", { rentals: 2, damage: 1 }) });
    const rentals = screen.getByRole("button", { name: /Cho thuê cây/ });
    expect(rentals.textContent).toContain("3");

    fireEvent.click(rentals);
    expect(rentals.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("link", { name: /Đơn thuê/ }).textContent).toContain("2");
    unmount();

    show({ groups: groups("overview") });
    expect(screen.getByRole("button", { name: /Cho thuê cây/ }).getAttribute("aria-expanded")).toBe("true");
  });

  it("shows one icon per group when collapsed", () => {
    show({ groups: groups("orders", { damage: 1 }), collapsed: true });
    expect(screen.getByRole("link", { name: "Tổng quan" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Cho thuê cây" })).toBeDefined();
    // Danh sách mục vẫn có trong DOM để hiện khi rê chuột / focus.
    expect(screen.getByRole("link", { name: /Hư hỏng/, hidden: true })).toBeDefined();
  });
});
