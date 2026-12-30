import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../app.js";
import { env } from "../config/env.js";
import { prisma } from "../database/prisma.js";
import {
  createEmployee,
  updateEmployeeProfile,
} from "../modules/employees/employee.service.js";
import {
  createEmployeeSchema,
  updateEmployeeProfileSchema,
} from "../modules/employees/employee.validation.js";

const runDatabaseTests = process.env.RUN_DATABASE_INTEGRATION_TESTS === "true";
const databaseTests = runDatabaseTests ? describe : describe.skip;
const suffix = randomUUID();
const email = `employee-create-${suffix}@example.test`;
let userId: string | undefined;
let branchId: string | undefined;
let transferBranchId: string | undefined;
let employeeId: string | undefined;
let roleId: string | undefined;
const createdPermissionIds: string[] = [];
const permissionKeys = [
  "employee.create",
  "employee.read",
  "employee.update",
  "organization.manage",
];
const password = "employee-create-test-password";
let managedBranchId: string | undefined;

if (
  runDatabaseTests &&
  !/(?:_|-)test$/i.test(new URL(env.DATABASE_URL).pathname.slice(1))
) {
  throw new Error(
    "Employee integration tests require a dedicated _test database",
  );
}

const metadata = () => {
  if (!userId) throw new Error("Test actor was not created");
  return {
    actorUserId: userId,
    actorEmployeeId: null,
    scopes: [
      {
        scopeType: "ALL" as const,
        scopeBranchId: null,
        scopeDepartmentId: null,
      },
    ],
    ipAddress: "127.0.0.1",
    userAgent: "employee integration test",
    requestId: `employee-create-${suffix}`,
  };
};

const createInput = (personalEmail: string, firstName = "Taylor") =>
  createEmployeeSchema.parse({
    hireDate: "2026-01-15",
    profile: { firstName, lastName: "Employee", personalEmail },
    assignment: { branchId },
  });

databaseTests("employee creation and profile management", () => {
  beforeAll(async () => {
    await prisma.$connect();
    const passwordHash = await bcrypt.hash(password, 4);
    const user = await prisma.user.create({
      data: { email, password: passwordHash },
      select: { id: true },
    });
    userId = user.id;
    const role = await prisma.role.create({
      data: { name: `EMPLOYEE_TEST_${suffix}` },
    });
    roleId = role.id;
    for (const key of permissionKeys) {
      let permission = await prisma.permission.findUnique({
        where: { key },
        select: { id: true },
      });
      if (!permission) {
        permission = await prisma.permission.create({
          data: { key },
          select: { id: true },
        });
        createdPermissionIds.push(permission.id);
      }
      await prisma.rolePermission.create({
        data: { roleId: role.id, permissionId: permission.id },
      });
    }
    await prisma.userRole.create({
      data: { userId: user.id, roleId: role.id, scopeType: "ALL" },
    });
    const branch = await prisma.branch.create({
      data: {
        name: `Employee Branch ${suffix}`,
        code: `EC${suffix.slice(0, 8)}`,
      },
      select: { id: true },
    });
    branchId = branch.id;
    const transferBranch = await prisma.branch.create({
      data: {
        name: `Transfer Branch ${suffix}`,
        code: `ET${suffix.slice(0, 8)}`,
      },
      select: { id: true },
    });
    transferBranchId = transferBranch.id;
  });

  afterAll(async () => {
    if (employeeId) {
      await prisma.auditLog.deleteMany({ where: { entityId: employeeId } });
      await prisma.employeeLifecycleEvent.deleteMany({
        where: { employeeId },
      });
      await prisma.employmentAssignment.deleteMany({ where: { employeeId } });
      await prisma.employeeProfile.deleteMany({ where: { employeeId } });
      await prisma.employee.delete({ where: { id: employeeId } });
    }
    if (branchId) await prisma.branch.delete({ where: { id: branchId } });
    if (transferBranchId) {
      await prisma.branch.delete({ where: { id: transferBranchId } });
    }
    if (managedBranchId) {
      await prisma.auditLog.deleteMany({
        where: { entityId: managedBranchId },
      });
      await prisma.branch.delete({ where: { id: managedBranchId } });
    }
    if (userId) {
      await prisma.auditLog.deleteMany({ where: { actorUserId: userId } });
      await prisma.user.delete({ where: { id: userId } });
    }
    if (roleId) await prisma.role.delete({ where: { id: roleId } });
    for (const permissionId of createdPermissionIds) {
      await prisma.permission.delete({ where: { id: permissionId } });
    }
  });

  it("creates and reads employees and updates profiles through authorized routes", async () => {
    const agent = request.agent(app);
    const login = await agent
      .post("/api/v1/auth/login")
      .set("origin", env.CLIENT_URL)
      .send({ email, password });
    expect(login.status).toBe(200);

    const createdBranch = await agent
      .post("/api/v1/organization/branches")
      .set("origin", env.CLIENT_URL)
      .send({
        name: `Managed Branch ${suffix}`,
        code: `MB${suffix.slice(0, 8)}`,
      });
    expect(createdBranch.status).toBe(201);
    managedBranchId = createdBranch.body.data.id;

    const updatedBranch = await agent
      .patch(`/api/v1/organization/branches/${managedBranchId}`)
      .set("origin", env.CLIENT_URL)
      .send({ name: `Updated Branch ${suffix}` });
    expect(updatedBranch.status).toBe(200);

    const deactivatedBranch = await agent
      .delete(`/api/v1/organization/branches/${managedBranchId}`)
      .set("origin", env.CLIENT_URL);
    expect(deactivatedBranch.status).toBe(200);
    expect(
      await prisma.auditLog.findMany({
        where: { entityId: managedBranchId },
        orderBy: { action: "asc" },
        select: { action: true, before: true, after: true, requestId: true },
      }),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: "BRANCH_CREATED", before: null }),
        expect.objectContaining({ action: "BRANCH_UPDATED" }),
        expect.objectContaining({ action: "BRANCH_DEACTIVATED" }),
      ]),
    );

    const created = await agent
      .post("/api/v1/employees")
      .set("origin", env.CLIENT_URL)
      .send({
        hireDate: "2026-01-15",
        profile: {
          firstName: "Taylor",
          lastName: "Employee",
          personalEmail: `profile-${suffix}@example.test`,
        },
        assignment: { branchId },
      });
    expect(created.status).toBe(201);
    const employee = created.body.data;
    employeeId = employee.id;

    expect(employee.employeeId).toMatch(/^EMP-\d{4,}$/);
    expect(employee.profile).not.toHaveProperty("employeeId");
    expect(employee.assignment).not.toHaveProperty("employeeId");

    const loaded = await agent.get(`/api/v1/employees/${employee.id}`);
    expect(loaded.status).toBe(200);
    expect(loaded.body.data.employeeId).toBe(employee.employeeId);

    const oldAssignments = await agent.get(
      `/api/v1/employees/${employee.id}/assignments`,
    );
    expect(oldAssignments.status).toBe(200);
    expect(oldAssignments.body.data).toHaveLength(1);

    const invalidTransferDate = await agent
      .post(`/api/v1/employees/${employee.id}/assignments`)
      .set("origin", env.CLIENT_URL)
      .send({
        effectiveDate: "2026-01-15",
        type: "TRANSFERRED",
        assignment: { branchId: transferBranchId },
      });
    expect(invalidTransferDate.status).toBe(400);

    const selfManager = await agent
      .post(`/api/v1/employees/${employee.id}/assignments`)
      .set("origin", env.CLIENT_URL)
      .send({
        effectiveDate: "2026-02-01",
        type: "TRANSFERRED",
        assignment: { managerId: employee.id },
      });
    expect(selfManager.status).toBe(400);

    const transfer = await agent
      .post(`/api/v1/employees/${employee.id}/assignments`)
      .set("origin", env.CLIENT_URL)
      .send({
        effectiveDate: "2026-02-01",
        type: "TRANSFERRED",
        reason: "Branch transfer",
        assignment: { branchId: transferBranchId },
      });
    expect(transfer.status).toBe(201);
    expect(transfer.body.data.assignment.branchId).toBe(transferBranchId);

    const history = await agent.get(
      `/api/v1/employees/${employee.id}/assignments`,
    );
    expect(history.status).toBe(200);
    expect(history.body.data).toHaveLength(2);
    expect(history.body.meta).toEqual({
      page: 1,
      limit: 20,
      total: 2,
      totalPages: 1,
    });
    expect(history.body.data[0].effectiveFrom).toBe("2026-02-01T00:00:00.000Z");
    expect(history.body.data[1].effectiveTo).toBe("2026-01-31T00:00:00.000Z");
    expect(history.body.data[0]).not.toHaveProperty("employeeId");

    const transferEvent = await prisma.employeeLifecycleEvent.findFirstOrThrow({
      where: { employeeId: employee.id, type: "TRANSFERRED" },
      select: { fromAssignmentId: true, toAssignmentId: true },
    });
    expect(transferEvent.toAssignmentId).toBe(transfer.body.data.assignment.id);
    expect(transferEvent.fromAssignmentId).toBe(history.body.data[1].id);

    const hireEvent = await prisma.employeeLifecycleEvent.findFirstOrThrow({
      where: { employeeId, type: "HIRED" },
      select: { toAssignmentId: true, effectiveDate: true },
    });
    expect(hireEvent.toAssignmentId).toBe(employee.assignment.id);
    expect(hireEvent.effectiveDate.toISOString()).toBe(
      "2026-01-15T00:00:00.000Z",
    );
    expect(
      await prisma.auditLog.findFirst({
        where: {
          actorUserId: userId,
          action: "EMPLOYEE_CREATED",
          entityId: employee.id,
        },
      }),
    ).not.toBeNull();

    const counterBeforeFailedCreate = await prisma.counter.findUniqueOrThrow({
      where: { key: "employee" },
      select: { nextValue: true },
    });
    await expect(
      createEmployee(
        createInput(`profile-${suffix}@example.test`, "Duplicate"),
        metadata(),
      ),
    ).rejects.toThrow();
    const counterAfterFailedCreate = await prisma.counter.findUniqueOrThrow({
      where: { key: "employee" },
      select: { nextValue: true },
    });
    expect(counterAfterFailedCreate.nextValue).toBe(
      counterBeforeFailedCreate.nextValue,
    );

    const profileUpdate = await agent
      .patch(`/api/v1/employees/${employee.id}/profile`)
      .set("origin", env.CLIENT_URL)
      .send({ phone: "+8801000000000" });
    expect(profileUpdate.status).toBe(200);
    const updatedProfile = profileUpdate.body.data;
    expect(updatedProfile.phone).toBe("+8801000000000");
    expect(
      await prisma.auditLog.findFirst({
        where: {
          actorUserId: userId,
          action: "EMPLOYEE_PROFILE_UPDATED",
          entityId: updatedProfile.id,
        },
      }),
    ).not.toBeNull();

    await expect(
      updateEmployeeProfile(
        employee.id,
        updateEmployeeProfileSchema.parse({ lastName: "Out of scope" }),
        {
          ...metadata(),
          scopes: [
            {
              scopeType: "SELF",
              scopeBranchId: null,
              scopeDepartmentId: null,
            },
          ],
        },
      ),
    ).rejects.toThrow("Employee not found");

    const invalidSeparationDate = await agent
      .post(`/api/v1/employees/${employee.id}/separation`)
      .set("origin", env.CLIENT_URL)
      .send({
        separationType: "RESIGNED",
        separationReason: "Personal reasons",
        lastWorkingDate: "2026-01-31",
      });
    expect(invalidSeparationDate.status).toBe(400);

    const separation = await agent
      .post(`/api/v1/employees/${employee.id}/separation`)
      .set("origin", env.CLIENT_URL)
      .send({
        separationType: "RESIGNED",
        separationReason: "Personal reasons",
        lastWorkingDate: "2026-03-01",
      });
    expect(separation.status).toBe(200);
    expect(separation.body.data.employmentStatus).toBe("SEPARATED");

    const invalidRehireDate = await agent
      .post(`/api/v1/employees/${employee.id}/rehire`)
      .set("origin", env.CLIENT_URL)
      .send({
        effectiveDate: "2026-03-01",
        assignment: { branchId },
      });
    expect(invalidRehireDate.status).toBe(400);

    const rehire = await agent
      .post(`/api/v1/employees/${employee.id}/rehire`)
      .set("origin", env.CLIENT_URL)
      .send({
        effectiveDate: "2026-04-01",
        assignment: { branchId },
        reason: "Returned to the company",
      });
    expect(rehire.status).toBe(201);
    expect(rehire.body.data.employmentStatus).toBe("ONBOARDING");

    const rehiredRecord = await prisma.employee.findUniqueOrThrow({
      where: { id: employee.id },
      select: {
        separationType: true,
        separationReason: true,
        lastWorkingDate: true,
      },
    });
    expect(rehiredRecord).toEqual({
      separationType: null,
      separationReason: null,
      lastWorkingDate: null,
    });

    const rehiredEvent = await prisma.employeeLifecycleEvent.findFirstOrThrow({
      where: { employeeId: employee.id, type: "REHIRED" },
      select: { payload: true, fromAssignmentId: true, toAssignmentId: true },
    });
    expect(rehiredEvent.payload).toEqual({
      previousSeparation: {
        separationType: "RESIGNED",
        separationReason: "Personal reasons",
        lastWorkingDate: "2026-03-01T00:00:00.000Z",
      },
    });
    expect(rehiredEvent.toAssignmentId).toBe(rehire.body.data.assignment.id);
    expect(rehiredEvent.fromAssignmentId).toBe(
      transfer.body.data.assignment.id,
    );

    const lifecycleHistory = await agent.get(
      `/api/v1/employees/${employee.id}/lifecycle-events`,
    );
    expect(lifecycleHistory.status).toBe(200);
    expect(lifecycleHistory.body.data).toHaveLength(4);
    expect(lifecycleHistory.body.meta.total).toBe(4);
    expect(
      await prisma.auditLog.findFirst({
        where: {
          actorUserId: userId,
          action: "EMPLOYEE_SEPARATED",
          entityId: employee.id,
        },
      }),
    ).not.toBeNull();
    expect(
      await prisma.auditLog.findFirst({
        where: {
          actorUserId: userId,
          action: "EMPLOYEE_REHIRED",
          entityId: employee.id,
        },
      }),
    ).not.toBeNull();
  }, 20_000);
});
