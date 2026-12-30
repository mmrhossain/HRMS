import { describe, expect, it } from "vitest";
import {
  lifecycleHistoryQuerySchema,
  rehireEmployeeSchema,
  separateEmployeeSchema,
} from "../modules/employees/lifecycle.validation.js";

describe("employee lifecycle validation", () => {
  it("validates required separation details and date-only values", () => {
    const separation = separateEmployeeSchema.parse({
      separationType: "RESIGNED",
      separationReason: "Personal reasons",
      lastWorkingDate: "2026-03-01",
    });
    expect(separation.lastWorkingDate.toISOString()).toBe(
      "2026-03-01T00:00:00.000Z",
    );
    expect(
      separateEmployeeSchema.safeParse({
        separationType: "RESIGNED",
        separationReason: "  ",
        lastWorkingDate: "2026-03-01",
      }).success,
    ).toBe(false);
  });

  it("defaults a rehire to onboarding and validates the status", () => {
    expect(
      rehireEmployeeSchema.parse({ effectiveDate: "2026-04-01" })
        .employmentStatus,
    ).toBe("ONBOARDING");
    expect(
      rehireEmployeeSchema.safeParse({
        effectiveDate: "2026-04-01",
        employmentStatus: "SEPARATED",
      }).success,
    ).toBe(false);
  });

  it("defaults lifecycle history pagination", () => {
    expect(lifecycleHistoryQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 20,
    });
  });
});
