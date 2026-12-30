import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { env } from "../config/env.js";
import { prisma } from "../database/prisma.js";
import { employeeScopeWhere } from "../modules/access-control/employee-scope.js";

const runDatabaseTests = process.env.RUN_DATABASE_INTEGRATION_TESTS === "true";
const databaseTests = runDatabaseTests ? describe : describe.skip;
const suffix = randomUUID();
const scope = (
  scopeType: "SELF" | "DIRECT_REPORTS" | "BRANCH",
  branchId: string | null = null,
) => ({
  scopeType,
  scopeBranchId: branchId,
  scopeDepartmentId: null,
});

if (
  runDatabaseTests &&
  !/(?:_|-)test$/i.test(new URL(env.DATABASE_URL).pathname.slice(1))
) {
  throw new Error("Auth integration tests require a dedicated _test database");
}

databaseTests("employee scope filters", () => {
  let homeBranchId: string;
  let otherBranchId: string;
  let managerId: string;
  let reportId: string;
  let coworkerId: string;
  let outsideEmployeeId: string;

  beforeAll(async () => {
    await prisma.$connect();
    const homeBranch = await prisma.branch.create({
      data: { name: `Scope Home ${suffix}`, code: `SH${suffix.slice(0, 8)}` },
      select: { id: true },
    });
    homeBranchId = homeBranch.id;
    const otherBranch = await prisma.branch.create({
      data: { name: `Scope Other ${suffix}`, code: `SO${suffix.slice(0, 8)}` },
      select: { id: true },
    });
    otherBranchId = otherBranch.id;

    const createEmployee = (label: string) =>
      prisma.employee.create({
        data: {
          employeeId: `SCOPE-${label}-${suffix}`,
          hireDate: new Date("2025-01-01T00:00:00.000Z"),
        },
        select: { id: true },
      });
    const manager = await createEmployee("MANAGER");
    managerId = manager.id;
    const report = await createEmployee("REPORT");
    reportId = report.id;
    const coworker = await createEmployee("COWORKER");
    coworkerId = coworker.id;
    const outsideEmployee = await createEmployee("OUTSIDE");
    outsideEmployeeId = outsideEmployee.id;

    const effectiveFrom = new Date("2025-01-01T00:00:00.000Z");
    await prisma.employmentAssignment.createMany({
      data: [
        { employeeId: managerId, branchId: homeBranchId, effectiveFrom },
        {
          employeeId: reportId,
          branchId: homeBranchId,
          managerId,
          effectiveFrom,
        },
        { employeeId: coworkerId, branchId: homeBranchId, effectiveFrom },
        {
          employeeId: outsideEmployeeId,
          branchId: otherBranchId,
          effectiveFrom,
        },
      ],
    });
  });

  afterAll(async () => {
    const employeeIds = [
      managerId,
      reportId,
      coworkerId,
      outsideEmployeeId,
    ].filter((id): id is string => Boolean(id));
    if (employeeIds.length > 0) {
      await prisma.employmentAssignment.deleteMany({
        where: { employeeId: { in: employeeIds } },
      });
      await prisma.employee.deleteMany({ where: { id: { in: employeeIds } } });
    }
    if (homeBranchId)
      await prisma.branch.delete({ where: { id: homeBranchId } });
    if (otherBranchId)
      await prisma.branch.delete({ where: { id: otherBranchId } });
  });

  const findVisibleIds = async (
    scopes: ReturnType<typeof scope>[],
    userEmployeeId: string | null,
  ) => {
    const employees = await prisma.employee.findMany({
      where: employeeScopeWhere(scopes, userEmployeeId),
      select: { id: true },
      orderBy: { id: "asc" },
    });
    return employees.map(({ id }) => id);
  };

  it("limits SELF to the authenticated user's own employee record", async () => {
    expect(await findVisibleIds([scope("SELF")], managerId)).toEqual([
      managerId,
    ]);
  });

  it("limits DIRECT_REPORTS to employees with a current assignment under the user", async () => {
    expect(await findVisibleIds([scope("DIRECT_REPORTS")], managerId)).toEqual([
      reportId,
    ]);
  });

  it("limits BRANCH to employees with a current assignment in the assigned branch", async () => {
    expect(await findVisibleIds([scope("BRANCH", homeBranchId)], null)).toEqual(
      [managerId, reportId, coworkerId].sort(),
    );
  });
});
