import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const testDatabaseUrl = process.env.HRMS_TEST_DATABASE_URL;

if (testDatabaseUrl) {
  const databaseName = new URL(testDatabaseUrl).pathname.slice(1);
  if (!/(?:_|-)test$/i.test(databaseName)) {
    throw new Error(
      "HRMS_TEST_DATABASE_URL must point to a database ending in _test or -test",
    );
  }
}

const databaseTests = testDatabaseUrl ? describe : describe.skip;
let prisma: PrismaClient | undefined;

databaseTests("database constraints", () => {
  beforeAll(async () => {
    if (!testDatabaseUrl) return;
    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: testDatabaseUrl }),
    });
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("rejects overlapping effective assignment dates", async () => {
    const client = prisma!;
    const employee = await client.employee.create({
      data: {
        employeeId: `TEST-${randomUUID()}`,
        hireDate: new Date("2026-01-01T00:00:00.000Z"),
      },
    });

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
    const employee = await client.employee.create({
      data: {
        employeeId: `TEST-${randomUUID()}`,
        hireDate: new Date("2026-01-01T00:00:00.000Z"),
      },
    });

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
      await client.employmentAssignment.deleteMany({
        where: { employeeId: employee.id },
      });
      await client.employee.delete({ where: { id: employee.id } });
    }
  });
});
