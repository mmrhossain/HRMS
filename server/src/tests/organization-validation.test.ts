import { describe, expect, it } from "vitest";
import { updateOrganizationSettingsSchema } from "../modules/organization/organization.validation.js";

describe("organization settings validation", () => {
  it("accepts and normalizes valid partial updates", () => {
    expect(
      updateOrganizationSettingsSchema.parse({
        name: "  Example Company  ",
        weekendDays: [5, 6],
      }),
    ).toEqual({ name: "Example Company", weekendDays: [5, 6] });
  });

  it("rejects an empty update and unknown fields", () => {
    expect(updateOrganizationSettingsSchema.safeParse({}).success).toBe(false);
    expect(
      updateOrganizationSettingsSchema.safeParse({ unknownSetting: true })
        .success,
    ).toBe(false);
  });

  it("rejects invalid currency, month, and duplicate weekend days", () => {
    expect(
      updateOrganizationSettingsSchema.safeParse({ defaultCurrency: "bdt" })
        .success,
    ).toBe(false);
    expect(
      updateOrganizationSettingsSchema.safeParse({ fiscalYearStartMonth: 13 })
        .success,
    ).toBe(false);
    expect(
      updateOrganizationSettingsSchema.safeParse({ weekendDays: [5, 5] })
        .success,
    ).toBe(false);
  });
});
