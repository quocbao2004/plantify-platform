import { afterEach, describe, expect, it } from "vitest";
import { rentalNextStep, rentalStage } from "@/features/admin/utils/rentalNextStep";
import type { AdminRentalOrder } from "@/features/admin/types";
import { setClockOffset } from "@/utils/clock";

const base = {
  status: "PENDING",
  end_date: "2027-03-31",
  needs_survey: false,
  survey_notes: "",
  contract: null,
  delivery: null,
  refund: null,
  payment_deadline: null,
} as unknown as AdminRentalOrder;

const order = (patch: Record<string, unknown>) => ({ ...base, ...patch }) as AdminRentalOrder;
const delivery = (status: string) => ({ status, scheduled_date: "2027-01-02" });

afterEach(() => setClockOffset(0));

describe("rentalNextStep", () => {
  it("asks the admin to survey a company order before approving", () => {
    expect(rentalNextStep(order({ needs_survey: true }))).toMatchObject({ key: "SURVEY", actor: "admin" });
    expect(rentalNextStep(order({ needs_survey: true, survey_notes: "Đã khảo sát" })).key).toBe("REVIEW");
  });

  it("waits on the customer to sign, then to pay, with the deadline", () => {
    const contract = { id: "c1", status: "DRAFT", sign_deadline: "2027-01-03T10:00:00+07:00" };
    expect(rentalNextStep(order({ status: "APPROVED", contract }))).toMatchObject({
      key: "WAIT_SIGN",
      actor: "customer",
      deadline: contract.sign_deadline,
    });
    expect(rentalNextStep(order({ status: "APPROVED" })).key).toBe("CREATE_CONTRACT");
    expect(rentalNextStep(order({ status: "CONTRACT_SIGNED", payment_deadline: "2027-01-05" }))).toMatchObject({
      key: "WAIT_PAYMENT",
      deadline: "2027-01-05",
    });
  });

  it("follows the delivery until the customer confirms the handover", () => {
    expect(rentalNextStep(order({ status: "PAID" })).key).toBe("ASSIGN_PLANTS");
    // Khách từ chối bàn giao: vận đơn bị hủy, quản lý gán lại.
    expect(rentalNextStep(order({ status: "PREPARED" })).key).toBe("ASSIGN_PLANTS");
    expect(rentalNextStep(order({ status: "PREPARED", delivery: delivery("PENDING") })).key).toBe("ASSIGN_STAFF");
    expect(rentalNextStep(order({ status: "PREPARED", delivery: delivery("ASSIGNED") }))).toMatchObject({
      key: "WAIT_DELIVERY",
      actor: "staff",
      date: "2027-01-02",
    });
    expect(rentalNextStep(order({ status: "PREPARED", delivery: delivery("SHIPPING") })).key).toBe("DELIVERING");
    expect(rentalNextStep(order({ status: "HANDOVER" }))).toMatchObject({ key: "WAIT_HANDOVER", actor: "customer" });
  });

  it("turns an active rental into a recall once the end date passes on the system clock", () => {
    const active = order({ status: "ACTIVE", end_date: new Date(Date.now() + 86_400_000).toLocaleDateString("sv-SE") });
    expect(rentalNextStep(active).key).toBe("RENTING");
    setClockOffset(3 * 86_400_000);
    expect(rentalNextStep(active).key).toBe("RECALL");
  });

  it("asks for a refund on a cancelled paid order, otherwise nothing is left", () => {
    expect(rentalNextStep(order({ status: "CANCELLED", refund: { status: "PENDING" } })).actor).toBe("admin");
    expect(rentalNextStep(order({ status: "CANCELLED" })).actor).toBe("done");
    expect(rentalStage(order({ status: "PREPARED" }))).toBe("deliver");
  });
});
