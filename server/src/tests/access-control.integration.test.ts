import { randomUUID } from "node:crypto";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { requirePermission } from "../modules/access-control/authorization.middleware.js";
import { env } from "../config/env.js";
import { prisma } from "../database/prisma.js";

const runDatabaseTests = process.env.RUN_DATABASE_INTEGRATION_TESTS === "true";
const databaseTests = runDatabaseTests ? describe : describe.skip;
const suffix = randomUUID();
const email = `access-control-${suffix}@example.test`;
const permissionKey = `test.permission.${suffix}`;
let userId: string | undefined;
let roleId: string | undefined;
let permissionId: string | undefined;

if (
  runDatabaseTests &&
  !/(?:_|-)test$/i.test(new URL(env.DATABASE_URL).pathname.slice(1))
) {
  throw new Error("Auth integration tests require a dedicated _test database");
}

const protectedApp = express();
protectedApp.get(
  "/protected",
  (req, _res, next) => {
    req.auth = {
      userId: userId ?? "missing-test-user",
      sessionId: "integration-session",
      email,
      employeeId: null,
      mustChangePassword: false,
    };
    next();
  },
  requirePermission(permissionKey),
  (req, res) => res.status(200).json(req.authorization),
);
protectedApp.get(
  "/unauthenticated",
  requirePermission(permissionKey),
  (_req, res) => res.sendStatus(200),
);

databaseTests("permission authorization", () => {
  beforeAll(async () => {
    await prisma.$connect();
    const user = await prisma.user.create({
      data: { email, password: "integration-test-hash" },
      select: { id: true },
    });
    userId = user.id;
    const permission = await prisma.permission.create({
      data: { key: permissionKey },
      select: { id: true },
    });
    permissionId = permission.id;
    const role = await prisma.role.create({ data: { name: `TEST_${suffix}` } });
    roleId = role.id;
  });

  afterAll(async () => {
    if (userId) await prisma.user.delete({ where: { id: userId } });
    if (roleId) await prisma.role.delete({ where: { id: roleId } });
    if (permissionId) {
      await prisma.permission.delete({ where: { id: permissionId } });
    }
  });

  it("denies a user without the requested permission", async () => {
    const response = await request(protectedApp).get("/protected");
    expect(response.status).toBe(403);
  });

  it("requires authentication before checking permissions", async () => {
    const response = await request(protectedApp).get("/unauthenticated");
    expect(response.status).toBe(401);
  });

  it("loads permission scopes from assigned roles", async () => {
    if (!userId || !roleId || !permissionId)
      throw new Error("Test setup failed");
    await prisma.rolePermission.create({
      data: { roleId, permissionId },
    });
    await prisma.userRole.create({
      data: { userId, roleId, scopeType: "ALL" },
    });

    const response = await request(protectedApp).get("/protected");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      permission: permissionKey,
      scopes: [
        { scopeType: "ALL", scopeBranchId: null, scopeDepartmentId: null },
      ],
    });
  });
});
