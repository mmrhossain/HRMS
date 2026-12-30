import { describe, expect, it } from "vitest";
import {
  createEmployeeSchema,
  updateEmployeeProfileSchema,
} from "../modules/employees/employee.validation.js";

const validEmployee = {
  hireDate: "2026-02-01",
  profile: {
    firstName: "Taylor",
    lastName: "Employee",
    personalEmail: "TAYLOR@EXAMPLE.TEST",
  },
  assignment: {},
};

describe("employee input validation", () => {
  it("normalizes a valid new employee and date-only fields", () => {
    const input = createEmployeeSchema.parse(validEmployee);
    expect(input.employmentType).toBe("PERMANENT");
    expect(input.hireDate.toISOString()).toBe("2026-02-01T00:00:00.000Z");
    expect(input.profile.personalEmail).toBe("taylor@example.test");
  });

  it("rejects probation and confirmation dates before hire", () => {
    expect(
      createEmployeeSchema.safeParse({
        ...validEmployee,
        probationEndDate: "2026-01-30",
      }).success,
    ).toBe(false);
    expect(
      createEmployeeSchema.safeParse({
        ...validEmployee,
        confirmationDate: "2026-01-30",
      }).success,
    ).toBe(false);
  });

  it("requires at least one allowed profile field for updates", () => {
    expect(updateEmployeeProfileSchema.safeParse({}).success).toBe(false);
    expect(
      updateEmployeeProfileSchema.safeParse({
        lastName: "Updated",
        employeeId: "must-not-be-client-controlled",
      }).success,
    ).toBe(false);
  });
});
