import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to seed the database");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const permissions = [
  { key: "employee.read", description: "View employee records" },
  { key: "employee.create", description: "Create employee records" },
  { key: "employee.update", description: "Update employee records" },
  { key: "employee.delete", description: "Delete employee records" },
  {
    key: "employee.view_sensitive",
    description: "View sensitive employee information",
  },
  { key: "organization.read", description: "View organization structure" },
  { key: "organization.manage", description: "Manage organization structure" },
  { key: "user.manage", description: "Manage user accounts" },
  { key: "role.manage", description: "Manage roles and permissions" },
  { key: "audit.read", description: "View audit records" },
] as const;

const roleDefinitions = [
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
] as const;

const main = async () => {
  await prisma.$transaction(async (transaction) => {
    const permissionIds = new Map<string, string>();

    for (const permission of permissions) {
      const record = await transaction.permission.upsert({
        where: { key: permission.key },
        update: { description: permission.description },
        create: permission,
        select: { id: true },
      });
      permissionIds.set(permission.key, record.id);
    }

    for (const role of roleDefinitions) {
      const record = await transaction.role.upsert({
        where: { name: role.name },
        update: { description: role.description },
        create: { name: role.name, description: role.description },
        select: { id: true },
      });

      await transaction.rolePermission.createMany({
        data: role.permissionKeys.map((key) => ({
          roleId: record.id,
          permissionId: permissionIds.get(key)!,
        })),
        skipDuplicates: true,
      });
    }

    await transaction.counter.upsert({
      where: { key: "EMPLOYEE_ID" },
      update: {},
      create: { key: "EMPLOYEE_ID", nextValue: 1 },
    });
  });
};

main()
  .catch((error: unknown) => {
    console.error("Database seeding failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
