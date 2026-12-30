import { describe, expect, it } from "vitest";
import {
  canCreateEmployeeInScope,
  employeeRecordScopeWhere,
  employeeScopeWhere,
} from "../modules/access-control/employee-scope.js";

describe("employee scope filters", () => {
  it("limits employee creation to assigned branch or department scopes", () => {
    expect(
      canCreateEmployeeInScope(
        [
          {
            scopeType: "BRANCH",
            scopeBranchId: "branch-a",
            scopeDepartmentId: null,
          },
        ],
        { branchId: "branch-a" },
      ),
    ).toBe(true);
    expect(
      canCreateEmployeeInScope(
        [
          {
            scopeType: "BRANCH",
            scopeBranchId: "branch-a",
            scopeDepartmentId: null,
          },
        ],
        { branchId: "branch-b" },
      ),
    ).toBe(false);
    expect(
      canCreateEmployeeInScope(
        [
          {
            scopeType: "DEPARTMENT",
            scopeBranchId: null,
            scopeDepartmentId: "department-a",
          },
        ],
        { departmentId: "department-a" },
      ),
    ).toBe(true);
  });

  it("allows every employee when an ALL scope is present", () => {
    expect(
      employeeScopeWhere(
        [
          {
            scopeType: "ALL",
            scopeBranchId: null,
            scopeDepartmentId: null,
          },
        ],
        null,
      ),
    ).toEqual({});
  });

  it("combines self and direct report scopes for the user's employee", () => {
    expect(
      employeeScopeWhere(
        [
          {
            scopeType: "SELF",
            scopeBranchId: null,
            scopeDepartmentId: null,
          },
          {
            scopeType: "DIRECT_REPORTS",
            scopeBranchId: null,
            scopeDepartmentId: null,
          },
        ],
        "manager-employee-id",
      ),
    ).toEqual({
      OR: [
        { id: "manager-employee-id" },
        {
          assignments: {
            some: { effectiveTo: null, managerId: "manager-employee-id" },
          },
        },
      ],
    });
  });

  it("limits branch and department scopes to current assignments", () => {
    expect(
      employeeScopeWhere(
        [
          {
            scopeType: "BRANCH",
            scopeBranchId: "branch-id",
            scopeDepartmentId: null,
          },
          {
            scopeType: "DEPARTMENT",
            scopeBranchId: null,
            scopeDepartmentId: "department-id",
          },
        ],
        null,
      ),
    ).toEqual({
      OR: [
        {
          assignments: {
            some: { effectiveTo: null, branchId: "branch-id" },
          },
        },
        {
          assignments: {
            some: { effectiveTo: null, departmentId: "department-id" },
          },
        },
      ],
    });
  });

  it("fails closed when there is no usable employee scope", () => {
    expect(
      employeeScopeWhere(
        [
          {
            scopeType: "SELF",
            scopeBranchId: null,
            scopeDepartmentId: null,
          },
        ],
        null,
      ),
    ).toEqual({ id: { in: [] } });
  });

  it("constrains a record check by both ID and authorized scope", () => {
    expect(
      employeeRecordScopeWhere(
        [
          {
            scopeType: "SELF",
            scopeBranchId: null,
            scopeDepartmentId: null,
          },
        ],
        "employee-id",
        "target-id",
      ),
    ).toEqual({
      AND: [{ id: "target-id" }, { OR: [{ id: "employee-id" }] }],
    });
  });
});
