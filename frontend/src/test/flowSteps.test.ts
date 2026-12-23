import { describe, expect, it } from "vitest";
import type { ContractClosing, PlantDamageReport } from "@/features/admin/types";
import { closingSteps, damageSteps } from "@/features/rentals/utils/flowSteps";

const states = (steps: { key: string; state: string }[]) => Object.fromEntries(steps.map((step) => [step.key, step.state]));

const report = (patch: Partial<PlantDamageReport>) =>
  ({
    status: "PENDING_REVIEW",
    at_return: false,
    cause_display: "",
    severity_display: "",
    compensation_status: "NONE",
    compensation_amount: "0",
    complaint_deadline: null,
    replacement_asset_code: "",
    replacement_date: null,
    replaced_at: null,
    created_at: "2026-12-20T02:00:00Z",
    ...patch,
  }) as PlantDamageReport;

describe("damageSteps", () => {
  it("waits for the manager while the report is new", () => {
    expect(states(damageSteps(report({})))).toEqual({
      reported: "done",
      assess: "current",
      replace: "upcoming",
      compensate: "upcoming",
    });
  });

  it("natural damage: a new plant, no compensation", () => {
    const steps = damageSteps(report({ status: "REPLACING", replacement_asset_code: "KT-9", replacement_date: "2026-12-22" }));
    expect(states(steps)).toMatchObject({ assess: "done", replace: "current", compensate: "skipped" });
  });

  it("found at recall: no replacement, the customer may complain about the bill", () => {
    const steps = damageSteps(
      report({ status: "RESOLVED", at_return: true, compensation_status: "PENDING", compensation_amount: "300000", complaint_deadline: "2026-12-25T02:00:00Z" }),
    );
    expect(states(steps)).toMatchObject({ replace: "skipped", compensate: "current" });
    expect(steps[3].role).toBe("CUSTOMER");
  });
});

describe("closingSteps", () => {
  const recall = { scheduled_date: "2026-12-24T02:00:00Z", status: "ASSIGNED", status_display: "Đã phân công", staff_name: "An" };

  it("before the plants are collected it shows the visit", () => {
    const steps = closingSteps("2026-12-23", { recall, return_record: null, settlement: null }, false);
    expect(states(steps)).toEqual({ expired: "done", collect: "current", confirm: "upcoming", settle: "upcoming", finish: "upcoming" });
    expect(steps[1].note).toContain("An");
  });

  it("after the customer confirms, the manager settles", () => {
    const closing = { recall, return_record: { status: "CONFIRMED", created_at: "2026-12-24" }, settlement: null } as unknown as ContractClosing;
    expect(states(closingSteps("2026-12-23", closing, true))).toMatchObject({ collect: "done", confirm: "done", settle: "current" });
  });

  it("everything bought out: no recall to confirm", () => {
    const closing = { recall: null, return_record: null, settlement: null } as ContractClosing;
    expect(states(closingSteps("2026-12-23", closing, true))).toMatchObject({ collect: "done", confirm: "skipped", settle: "current" });
  });
});
