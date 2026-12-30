import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../app.js";
import { env } from "../config/env.js";
import { prisma } from "../database/prisma.js";

const runDatabaseTests = process.env.RUN_DATABASE_INTEGRATION_TESTS === "true";
const databaseTests = runDatabaseTests ? describe : describe.skip;
const email = `auth-test-${randomUUID()}@example.test`;
const password = "test-password-42";
let userId: string | undefined;

const getCookieValue = (cookies: string[], name: string): string | undefined =>
  cookies
    .find((cookie) => cookie.startsWith(`${name}=`))
    ?.split(";", 1)[0]
    .slice(name.length + 1);

const getSetCookies = (response: request.Response): string[] => {
  const header = response.headers["set-cookie"];
  return Array.isArray(header) ? header : header ? [header] : [];
};

if (
  runDatabaseTests &&
  !/(?:_|-)test$/i.test(new URL(env.DATABASE_URL).pathname.slice(1))
) {
  throw new Error("Auth integration tests require a dedicated _test database");
}

databaseTests("login and logout", () => {
  beforeAll(async () => {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
    const passwordHash = await bcrypt.hash(password, 4);
    const user = await prisma.user.create({
      data: { email, password: passwordHash, mustChangePassword: true },
      select: { id: true },
    });
    userId = user.id;
  });

  afterAll(async () => {
    if (!userId) return;
    await prisma.auditLog.deleteMany({ where: { actorUserId: userId } });
    await prisma.user.delete({ where: { id: userId } });
  });

  it("sets HttpOnly cookies and logout revokes the refresh session", async () => {
    const agent = request.agent(app);
    const login = await agent
      .post("/api/v1/auth/login")
      .set("origin", env.CLIENT_URL)
      .set("user-agent", "HRMS auth integration test")
      .send({ email, password });

    expect(login.status).toBe(200);
    expect(login.body.success).toBe(true);
    expect(login.body.data.user).toEqual({
      id: userId,
      email,
      employeeId: null,
      mustChangePassword: true,
    });
    expect(login.body.data.user).not.toHaveProperty("password");

    const cookies = getSetCookies(login);
    expect(cookies).toHaveLength(2);
    expect(cookies.every((cookie) => /httponly/i.test(cookie))).toBe(true);
    expect(cookies.some((cookie) => cookie.startsWith("hrms_access="))).toBe(
      true,
    );
    expect(cookies.some((cookie) => cookie.startsWith("hrms_refresh="))).toBe(
      true,
    );

    const currentUser = await agent.get("/api/v1/auth/me");
    expect(currentUser.status).toBe(200);
    expect(currentUser.body.data.user).toEqual(login.body.data.user);

    const session = await prisma.authSession.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
    expect(session).not.toBeNull();
    const refreshToken = getCookieValue(cookies, "hrms_refresh");
    expect(refreshToken).toBeDefined();
    expect(session?.refreshTokenHash).not.toBe(refreshToken);

    const logout = await agent
      .post("/api/v1/auth/logout")
      .set("origin", env.CLIENT_URL);

    expect(logout.status).toBe(200);
    expect(logout.body.data.loggedOut).toBe(true);
    expect((await agent.get("/api/v1/auth/me")).status).toBe(401);
    const revokedSession = await prisma.authSession.findUnique({
      where: { id: session?.id },
      select: { revokedAt: true },
    });
    expect(revokedSession?.revokedAt).not.toBeNull();
    expect(
      await prisma.auditLog.findFirst({
        where: {
          actorUserId: userId,
          action: "AUTH_SESSION_REVOKED",
          entityId: session?.id,
        },
      }),
    ).not.toBeNull();
  });

  it("rejects missing and malformed access tokens", async () => {
    const missingToken = await request(app).get("/api/v1/auth/me");
    const malformedToken = await request(app)
      .get("/api/v1/auth/me")
      .set("cookie", "hrms_access=not-a-jwt");

    expect(missingToken.status).toBe(401);
    expect(malformedToken.status).toBe(401);
  });

  it("rejects active sessions after the account is deactivated", async () => {
    const agent = request.agent(app);
    const login = await agent
      .post("/api/v1/auth/login")
      .set("origin", env.CLIENT_URL)
      .send({ email, password });
    expect(login.status).toBe(200);

    await prisma.user.update({
      where: { id: userId },
      data: { isActive: false },
    });
    try {
      expect((await agent.get("/api/v1/auth/me")).status).toBe(401);
      const refresh = await agent
        .post("/api/v1/auth/refresh")
        .set("origin", env.CLIENT_URL);
      expect(refresh.status).toBe(401);
    } finally {
      await prisma.user.update({
        where: { id: userId },
        data: { isActive: true },
      });
    }
  });

  it("uses the same response for unknown users and wrong passwords", async () => {
    const wrongPassword = await request(app)
      .post("/api/v1/auth/login")
      .set("origin", env.CLIENT_URL)
      .send({ email, password: "wrong-password" });
    const unknownUser = await request(app)
      .post("/api/v1/auth/login")
      .set("origin", env.CLIENT_URL)
      .send({ email: "unknown@example.test", password: "wrong-password" });

    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownUser.body);
    expect(wrongPassword.body.message).toBe("Invalid email or password");
  });

  it("locks the account after repeated failed password attempts", async () => {
    await prisma.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await request(app)
        .post("/api/v1/auth/login")
        .set("origin", env.CLIENT_URL)
        .send({ email, password: "wrong-password" });
      expect(response.status).toBe(401);
    }

    const lockedUserAttempt = await request(app)
      .post("/api/v1/auth/login")
      .set("origin", env.CLIENT_URL)
      .send({ email, password });
    const account = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { failedLoginAttempts: true, lockedUntil: true },
    });

    expect(lockedUserAttempt.status).toBe(401);
    expect(lockedUserAttempt.body.message).toBe("Invalid email or password");
    expect(account.failedLoginAttempts).toBe(5);
    expect(account.lockedUntil?.getTime()).toBeGreaterThan(Date.now());
    await prisma.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  });

  it("rejects login requests with a missing or foreign origin", async () => {
    const missingOrigin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password });
    const foreignOrigin = await request(app)
      .post("/api/v1/auth/login")
      .set("origin", "https://attacker.example")
      .send({ email, password });

    expect(missingOrigin.status).toBe(403);
    expect(foreignOrigin.status).toBe(403);
  });

  it("rotates refresh tokens and revokes the full session chain on reuse", async () => {
    const agent = request.agent(app);
    const login = await agent
      .post("/api/v1/auth/login")
      .set("origin", env.CLIENT_URL)
      .send({ email, password });
    expect(login.status).toBe(200);
    const originalRefreshToken = getCookieValue(
      getSetCookies(login),
      "hrms_refresh",
    );
    const originalAccessToken = getCookieValue(
      getSetCookies(login),
      "hrms_access",
    );
    expect(originalRefreshToken).toBeDefined();
    expect(originalAccessToken).toBeDefined();

    const originalSession = await prisma.authSession.findFirstOrThrow({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
    const refresh = await agent
      .post("/api/v1/auth/refresh")
      .set("origin", env.CLIENT_URL);
    expect(refresh.status).toBe(200);
    expect((await agent.get("/api/v1/auth/me")).status).toBe(200);

    const oldAccess = await request(app)
      .get("/api/v1/auth/me")
      .set("cookie", `hrms_access=${originalAccessToken}`);
    expect(oldAccess.status).toBe(401);

    const updatedOriginalSession = await prisma.authSession.findUniqueOrThrow({
      where: { id: originalSession.id },
    });
    expect(updatedOriginalSession.revokedAt).not.toBeNull();
    expect(updatedOriginalSession.replacedBySessionId).not.toBeNull();

    const rotatedSession = await prisma.authSession.findUniqueOrThrow({
      where: { id: updatedOriginalSession.replacedBySessionId ?? "" },
    });
    expect(originalSession.id).not.toBe(rotatedSession.id);

    const rotatedCookie = getCookieValue(
      getSetCookies(refresh),
      "hrms_refresh",
    );
    expect(rotatedCookie).toBeDefined();
    expect(rotatedSession.refreshTokenHash).not.toBe(rotatedCookie);
    expect(rotatedSession.refreshTokenHash).not.toBe(originalRefreshToken);

    const reuse = await request(app)
      .post("/api/v1/auth/refresh")
      .set("origin", env.CLIENT_URL)
      .set("cookie", `hrms_refresh=${originalRefreshToken}`);
    expect(reuse.status).toBe(401);

    const sessions = await prisma.authSession.findMany({ where: { userId } });
    expect(sessions.length).toBeGreaterThanOrEqual(2);
    expect(sessions.every((session) => session.revokedAt !== null)).toBe(true);
    expect(
      await prisma.auditLog.findFirst({
        where: { actorUserId: userId, action: "AUTH_REFRESH_TOKEN_REUSE" },
      }),
    ).not.toBeNull();
  });
});
