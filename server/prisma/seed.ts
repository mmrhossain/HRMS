import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { EMPLOYEE_COUNTER_KEY } from "../src/common/constants/employee.js";
import { env } from "../src/config/env.js";

const permissions = [
  { key: "employee.read", description: "View employee records" },
  { key: "employee.create", description: "Create employee records" },
  { key: "employee.update", description: "Update employee records" },
  {
    key: "employee.view_sensitive",
    description: "View sensitive employee information",
  },
  { key: "organization.read", description: "View organization settings" },
  { key: "organization.manage", description: "Manage organization settings" },
  { key: "user.read", description: "View user accounts" },
  { key: "user.manage", description: "Manage user accounts" },
  { key: "role.read", description: "View roles and permissions" },
  { key: "role.manage", description: "Manage roles and permissions" },
  { key: "audit.read", description: "View audit records" },
] as const;

type PermissionKey = (typeof permissions)[number]["key"];

const roleDefinitions: {
  name: string;
  description: string;
  permissionKeys: readonly PermissionKey[];
}[] = [
  {
    name: "SUPER_ADMIN",
    description: "Full access to HRMS administration",
    permissionKeys: permissions.map(({ key }) => key),
  },
  {
    name: "HR_ADMIN",
    description: "Manage HR operations and access control",
    permissionKeys: permissions.map(({ key }) => key),
  },
  {
    name: "HR_OFFICER",
    description: "Create and update employee records",
    permissionKeys: [
      "employee.read",
      "employee.create",
      "employee.update",
      "organization.read",
    ],
  },
  {
    name: "MANAGER",
    description: "View employee records within assigned scope",
    permissionKeys: ["employee.read"],
  },
  {
    name: "EMPLOYEE",
    description: "View permitted employee records",
    permissionKeys: ["employee.read"],
  },
  {
    name: "FINANCE",
    description: "View employee records required for finance operations",
    permissionKeys: ["employee.read", "employee.view_sensitive"],
  },
  {
    name: "AUDITOR",
    description: "Read employee and audit records",
    permissionKeys: ["employee.read", "audit.read"],
  },
];

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
});

const seed = async (): Promise<void> => {
  const {
    SEED_ADMIN_EMAIL,
    SEED_ADMIN_PASSWORD,
    SEED_ORGANIZATION_NAME,
    SEED_ORGANIZATION_FISCAL_YEAR_START_MONTH,
  } = env;

  if (
    !SEED_ADMIN_EMAIL ||
    !SEED_ADMIN_PASSWORD ||
    !SEED_ORGANIZATION_NAME ||
    SEED_ORGANIZATION_FISCAL_YEAR_START_MONTH === undefined
  ) {
    throw new Error(
      "Set SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, SEED_ORGANIZATION_NAME, and SEED_ORGANIZATION_FISCAL_YEAR_START_MONTH before seeding",
    );
  }

  const passwordHash = await bcrypt.hash(SEED_ADMIN_PASSWORD, 12);

  await prisma.$transaction(async (transaction) => {
    const permissionIds = new Map<PermissionKey, string>();

    for (const permission of permissions) {
      const record = await transaction.permission.upsert({
        where: { key: permission.key },
        update: { description: permission.description },
        create: permission,
        select: { id: true },
      });
      permissionIds.set(permission.key, record.id);
    }

    const roleIds = new Map<string, string>();
    for (const role of roleDefinitions) {
      const record = await transaction.role.upsert({
        where: { name: role.name },
        update: { description: role.description },
        create: { name: role.name, description: role.description },
        select: { id: true },
      });
      roleIds.set(role.name, record.id);

      await transaction.rolePermission.deleteMany({
        where: { roleId: record.id },
      });
      await transaction.rolePermission.createMany({
        data: role.permissionKeys.map((key) => {
          const permissionId = permissionIds.get(key);
          if (!permissionId) {
            throw new Error(`Permission ${key} is not defined`);
          }
          return { roleId: record.id, permissionId };
        }),
        skipDuplicates: true,
      });
    }

    await transaction.$executeRaw`
      INSERT INTO "Organization" (
        "id",
        "name",
        "fiscalYearStartMonth",
        "createdAt",
        "updatedAt"
      )
      VALUES (
        ${randomUUID()},
        ${SEED_ORGANIZATION_NAME},
        ${SEED_ORGANIZATION_FISCAL_YEAR_START_MONTH},
        NOW(),
        NOW()
      )
      ON CONFLICT ((true)) DO NOTHING
    `;

    await transaction.counter.upsert({
      where: { key: EMPLOYEE_COUNTER_KEY },
      update: {},
      create: { key: EMPLOYEE_COUNTER_KEY, nextValue: 1 },
    });

    const admin = await transaction.user.upsert({
      where: { email: SEED_ADMIN_EMAIL },
      update: {},
      create: {
        email: SEED_ADMIN_EMAIL,
        password: passwordHash,
        mustChangePassword: true,
      },
      select: { id: true },
    });

    const superAdminRoleId = roleIds.get("SUPER_ADMIN");
    if (!superAdminRoleId) {
      throw new Error("SUPER_ADMIN role is not defined");
    }

    await transaction.userRole.createMany({
      data: [{ userId: admin.id, roleId: superAdminRoleId, scopeType: "ALL" }],
      skipDuplicates: true,
    });
  });
};

seed()
  .then(() => {
    console.info("Database seed completed");
  })
  .catch((error: unknown) => {
    console.error(
      "Database seeding failed",
      error instanceof Error ? error.name : "UnknownError",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
