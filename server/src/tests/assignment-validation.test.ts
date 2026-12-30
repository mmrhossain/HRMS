import { describe, expect, it } from "vitest";
import { transferAssignmentSchema } from "../modules/employees/assignment.validation.js";

describe("assignment transfer validation", () => {
  it("accepts a dated assignment change", () => {
    const transfer = transferAssignmentSchema.parse({
      effectiveDate: "2026-03-01",
      type: "TRANSFERRED",
      assignment: {
        branchId: "9a4fb912-1830-4c3b-8b0e-e4c5d0db0ce2",
      },
    });
    expect(transfer.effectiveDate.toISOString()).toBe(
      "2026-03-01T00:00:00.000Z",
    );
  });

  it("rejects an empty assignment or an unsupported event type", () => {
    expect(
      transferAssignmentSchema.safeParse({
        effectiveDate: "2026-03-01",
        type: "TRANSFERRED",
        assignment: {},
      }).success,
    ).toBe(false);
    expect(
      transferAssignmentSchema.safeParse({
        effectiveDate: "2026-03-01",
        type: "MANAGER_CHANGED",
        assignment: {
          managerId: "9a4fb912-1830-4c3b-8b0e-e4c5d0db0ce2",
        },
      }).success,
    ).toBe(false);
  });
});
