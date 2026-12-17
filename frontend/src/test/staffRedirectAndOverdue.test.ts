import { describe, expect, it } from "vitest";
import { destinationForRole } from "@/features/auth/utils/checkoutRedirect";
import { isOverdueRental } from "@/features/admin/pages/AdminRentalsPage";

describe("destinationForRole", () => {
  it("sends staff to their tasks and admins to the dashboard", () => {
    expect(destinationForRole("/", "DELIVERY")).toBe("/staff/tasks");
    expect(destinationForRole("/", "WARRANTY")).toBe("/staff/tasks");
    expect(destinationForRole("/", "ADMIN")).toBe("/admin");
    expect(destinationForRole("/", "CUSTOMER")).toBe("/");
  });

  it("keeps a page the user was sent back to", () => {
    expect(destinationForRole("/checkout", "STAFF")).toBe("/checkout");
  });
});

describe("isOverdueRental", () => {
  const today = new Date(2026, 11, 17);

  it("flags an active rental past its end date", () => {
    expect(isOverdueRental({ status: "ACTIVE", end_date: "2026-12-16" }, today)).toBe(true);
  });

  it("does not flag the last day or a finished rental", () => {
    expect(isOverdueRental({ status: "ACTIVE", end_date: "2026-12-17" }, today)).toBe(false);
    expect(isOverdueRental({ status: "COMPLETED", end_date: "2026-12-01" }, today)).toBe(false);
  });
});
