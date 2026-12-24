import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client.js";
import { env } from "../config/env.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const testDatabaseUrl = env.NODE_ENV === "test" ? env.DATABASE_URL : undefined;
const runDatabaseTests = process.env.RUN_DATABASE_INTEGRATION_TESTS === "true";

if (runDatabaseTests && !testDatabaseUrl) {
  throw new Error(
    "DATABASE_URL_TEST is required when RUN_DATABASE_INTEGRATION_TESTS is true",
  );
}

if (runDatabaseTests && testDatabaseUrl) {
  const databaseName = new URL(testDatabaseUrl).pathname.slice(1);
  if (!/(?:_|-)test$/i.test(databaseName)) {
    throw new Error(
      "DATABASE_URL_TEST must point to a database ending in _test or -test",
    );
  }
}

const databaseTests = runDatabaseTests ? describe : describe.skip;
let prisma: PrismaClient | undefined;

const createEmployee = async (client: PrismaClient) =>
  client.employee.create({
    data: {
      employeeId: `TEST-${randomUUID()}`,
      hireDate: new Date("2026-01-01T00:00:00.000Z"),
    },
  });

databaseTests("database relationships and constraints", () => {
  beforeAll(async () => {
    if (!testDatabaseUrl) return;
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: testDatabaseUrl }),
    });
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("rejects overlapping effective assignment dates", async () => {
    const client = prisma!;
    const employee = await createEmployee(client);

    try {
      await client.employmentAssignment.create({
        data: {
          employeeId: employee.id,
          effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
          effectiveTo: new Date("2026-01-31T00:00:00.000Z"),
        },
      });

      await expect(
        client.employmentAssignment.create({
          data: {
            employeeId: employee.id,
            effectiveFrom: new Date("2026-01-31T00:00:00.000Z"),
            effectiveTo: new Date("2026-02-28T00:00:00.000Z"),
          },
        }),
      ).rejects.toThrow();
    } finally {
      await client.employmentAssignment.deleteMany({
        where: { employeeId: employee.id },
      });
      await client.employee.delete({ where: { id: employee.id } });
    }
  });

  it("rejects assignment dates with the end before the start", async () => {
    const client = prisma!;
    const employee = await createEmployee(client);

    try {
      await expect(
        client.employmentAssignment.create({
          data: {
            employeeId: employee.id,
            effectiveFrom: new Date("2026-02-01T00:00:00.000Z"),
            effectiveTo: new Date("2026-01-31T00:00:00.000Z"),
          },
        }),
      ).rejects.toThrow();
    } finally {
      await client.employee.delete({ where: { id: employee.id } });
    }
  });

  it("rejects probation, confirmation, and last working dates before hire", async () => {
    const client = prisma!;
    const earlierDate = new Date("2025-12-31T00:00:00.000Z");
    const hireDate = new Date("2026-01-01T00:00:00.000Z");

    await expect(
      client.employee.create({
        data: {
          employeeId: `TEST-${randomUUID()}`,
          hireDate,
          probationEndDate: earlierDate,
        },
      }),
    ).rejects.toThrow();
    await expect(
      client.employee.create({
        data: {
          employeeId: `TEST-${randomUUID()}`,
          hireDate,
          confirmationDate: earlierDate,
        },
      }),
    ).rejects.toThrow();
    await expect(
      client.employee.create({
        data: {
          employeeId: `TEST-${randomUUID()}`,
          hireDate,
          lastWorkingDate: earlierDate,
        },
      }),
    ).rejects.toThrow();
  });

  it("allows only one current assignment per employee", async () => {
    const client = prisma!;
    const employee = await createEmployee(client);

    try {
      await client.employmentAssignment.create({
        data: {
          employeeId: employee.id,
          effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        },
      });

      await expect(
        client.employmentAssignment.create({
          data: {
            employeeId: employee.id,
            effectiveFrom: new Date("2026-02-01T00:00:00.000Z"),
          },
        }),
      ).rejects.toThrow();
    } finally {
      await client.employmentAssignment.deleteMany({
        where: { employeeId: employee.id },
      });
      await client.employee.delete({ where: { id: employee.id } });
    }
  });

  it("rejects an employee managing their own assignment", async () => {
    const client = prisma!;
    const employee = await createEmployee(client);

    try {
      await expect(
        client.employmentAssignment.create({
          data: {
            employeeId: employee.id,
            managerId: employee.id,
            effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
          },
        }),
      ).rejects.toThrow();
    } finally {
      await client.employee.delete({ where: { id: employee.id } });
    }
  });

  it("requires a separated employee to have a last working date", async () => {
    const client = prisma!;

    await expect(
      client.employee.create({
        data: {
          employeeId: `TEST-${randomUUID()}`,
          employmentStatus: "SEPARATED",
          separationType: "RESIGNED",
          hireDate: new Date("2026-01-01T00:00:00.000Z"),
        },
      }),
    ).rejects.toThrow();
  });

  it("rejects deleting an employee that has a profile", async () => {
    const client = prisma!;
    const employee = await createEmployee(client);
    const profile = await client.employeeProfile.create({
      data: {
        employeeId: employee.id,
        firstName: "Test",
        lastName: "Employee",
      },
    });

    try {
      await expect(
        client.employee.delete({ where: { id: employee.id } }),
      ).rejects.toThrow();
    } finally {
      await client.employeeProfile.delete({ where: { id: profile.id } });
      await client.employee.delete({ where: { id: employee.id } });
    }
  });

  it("rejects a role assignment whose scope type has no matching scope id", async () => {
    const client = prisma!;
    const suffix = randomUUID();
    const user = await client.user.create({
      data: {
        email: `scope-${suffix}@example.test`,
        password: "integration-test-hash",
      },
    });
    const role = await client.role.create({
      data: { name: `TEST-${suffix}` },
    });

    try {
      await expect(
        client.userRole.create({
          data: { userId: user.id, roleId: role.id, scopeType: "BRANCH" },
        }),
      ).rejects.toThrow();
    } finally {
      await client.role.delete({ where: { id: role.id } });
      await client.user.delete({ where: { id: user.id } });
    }
  });

  it("treats null scope values as equal for user role uniqueness", async () => {
    const client = prisma!;
    const suffix = randomUUID();
    const user = await client.user.create({
      data: {
        email: `role-scope-${suffix}@example.test`,
        password: "integration-test-hash",
      },
    });
    const role = await client.role.create({
      data: { name: `TEST-SCOPE-${suffix}` },
    });

    try {
      await client.userRole.create({
        data: { userId: user.id, roleId: role.id, scopeType: "ALL" },
      });
      await expect(
        client.userRole.create({
          data: { userId: user.id, roleId: role.id, scopeType: "ALL" },
        }),
      ).rejects.toThrow();
    } finally {
      await client.role.delete({ where: { id: role.id } });
      await client.user.delete({ where: { id: user.id } });
    }
  });

  it("allows only one organization settings row", async () => {
    const client = prisma!;
    const existing = await client.organization.findFirst({
      select: { id: true },
    });
    const testOrganization = existing
      ? undefined
      : await client.organization.create({
          data: {
            name: `Integration test ${randomUUID()}`,
            fiscalYearStartMonth: 1,
          },
        });

    try {
      await expect(
        client.organization.create({
          data: {
            name: `Duplicate ${randomUUID()}`,
            fiscalYearStartMonth: 1,
          },
        }),
      ).rejects.toThrow();
    } finally {
      if (testOrganization) {
        await client.organization.delete({
          where: { id: testOrganization.id },
        });
      }
    }
  });
});
