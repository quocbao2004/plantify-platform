import { describe, expect, it } from "vitest";
import type { AccountTodo } from "@/features/account/api/accountApi";
import { customerNextStep, customerStage } from "@/features/account/utils/customerNextStep";
import { rentalDetailPath, todoLink } from "@/features/account/utils/todoLink";
import type { CustomerRentalOrder } from "@/features/rentals/types";

const order = (patch: Record<string, unknown>) =>
  ({ id: "o1", status: "PENDING", contract: null, delivery: null, payment_deadline: null, ...patch }) as unknown as CustomerRentalOrder;

const todo = (patch: Partial<AccountTodo>): AccountTodo => ({
  kind: "PAY_INVOICE",
  order_id: "o1",
  order_code: "RO-1",
  contract_code: "HD-1",
  deadline: null,
  amount: "56050",
  target_id: "i1",
  tab: "payments",
  label: "",
  ...patch,
});

describe("customerNextStep", () => {
  it("tells the customer when it is their turn and where to act", () => {
    const contract = { id: "c1", status: "DRAFT", sign_deadline: "2027-01-03T10:00:00+07:00" };
    expect(customerNextStep(order({ status: "APPROVED", contract }))).toMatchObject({
      key: "SIGN",
      actor: "you",
      tab: "contract",
      deadline: contract.sign_deadline,
    });
    expect(customerNextStep(order({ status: "CONTRACT_SIGNED", payment_deadline: "2027-01-04" }))).toMatchObject({
      key: "PAY",
      actor: "you",
      deadline: "2027-01-04",
    });
    expect(customerNextStep(order({ status: "HANDOVER" }))).toMatchObject({ key: "CONFIRM_HANDOVER", actor: "you" });
  });

  it("shows the shop's turn while it reviews, prepares and delivers", () => {
    expect(customerNextStep(order({})).actor).toBe("shop");
    expect(customerNextStep(order({ status: "PAID" })).key).toBe("PREPARING");
    expect(customerNextStep(order({ status: "PREPARED", delivery: { status: "ASSIGNED" } })).key).toBe("DELIVERY");
  });

  it("separates renting from settling", () => {
    expect(customerNextStep(order({ status: "ACTIVE", contract: { status: "ACTIVE" } })).key).toBe("RENTING");
    expect(customerNextStep(order({ status: "ACTIVE", contract: { status: "SETTLING" } }))).toMatchObject({
      key: "SETTLING",
      actor: "you",
    });
    expect(customerStage(order({ status: "CANCELLED" }))).toBe("finish");
  });
});

describe("todoLink", () => {
  it("opens the rental at the todo's tab, and purchase deliveries on the orders page", () => {
    expect(todoLink(todo({}))).toBe("/account/rentals/o1?tab=payments");
    expect(todoLink(todo({ tab: "overview", kind: "CONFIRM_HANDOVER" }))).toBe("/account/rentals/o1");
    expect(todoLink(todo({ kind: "CONFIRM_PURCHASE_DELIVERY", order_id: "p1" }))).toBe("/account/orders");
    expect(rentalDetailPath("o2", "care")).toBe("/account/rentals/o2?tab=care");
  });
});
