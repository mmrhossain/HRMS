import { describe, expect, it } from "vitest";
import {
  branchCreateSchema,
  departmentCreateSchema,
  departmentListQuerySchema,
  masterListQuerySchema,
} from "../modules/organization/organization-master.validation.js";

describe("organization master data validation", () => {
  it("normalizes codes and trims names", () => {
    expect(
      branchCreateSchema.parse({ name: "  Dhaka  ", code: "dh-01" }),
    ).toEqual({ name: "Dhaka", code: "DH-01" });
  });

  it("accepts optional department branch assignment", () => {
    expect(
      departmentCreateSchema.parse({ name: "People", code: "PEOPLE" }),
    ).toEqual({ name: "People", code: "PEOPLE" });
    expect(
      departmentCreateSchema.safeParse({
        name: "People",
        code: "PEOPLE",
        branchId: "not-a-uuid",
      }).success,
    ).toBe(false);
  });

  it("validates and defaults list pagination and filters", () => {
    expect(masterListQuerySchema.parse({ search: "  dhaka  " })).toEqual({
      page: 1,
      limit: 20,
      search: "dhaka",
      isActive: undefined,
    });
    expect(
      masterListQuerySchema.safeParse({ page: 0, limit: 101 }).success,
    ).toBe(false);
    expect(
      masterListQuerySchema.safeParse({
        branchId: "4e55e9af-dcb6-48c8-b96a-10bdf53183da",
      }).success,
    ).toBe(false);
    expect(
      departmentListQuerySchema.safeParse({
        branchId: "4e55e9af-dcb6-48c8-b96a-10bdf53183da",
      }).success,
    ).toBe(true);
  });
});
