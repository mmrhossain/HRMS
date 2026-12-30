import { createHash, randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { UnauthorizedError } from "../../common/errors/app-error.js";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { prisma } from "../../database/prisma.js";
import { writeAuditLog } from "../audit/audit.service.js";
import {
  ACCOUNT_LOCKOUT_MS,
  AUTH_TOKEN_AUDIENCE,
  AUTH_TOKEN_ISSUER,
  MAX_FAILED_LOGIN_ATTEMPTS,
} from "./auth.constants.js";
import type { LoginInput } from "./auth.validation.js";

type RequestMetadata = {
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
};

type LockedSession = {
  id: string;
  userId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedBySessionId: string | null;
};

const durationToSeconds = (duration: string): number => {
  const match = /^([1-9]\d*)([smhd])$/.exec(duration);
  if (!match) throw new Error("Invalid token duration configuration");

  const value = Number(match[1]);
  const multiplier = { s: 1, m: 60, h: 3600, d: 86400 }[
    match[2] as "s" | "m" | "h" | "d"
  ];
  return value * multiplier;
};

const hashRefreshToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

const createRefreshToken = () => ({
  value: randomBytes(32).toString("base64url"),
  expiresAt: new Date(
    Date.now() + durationToSeconds(env.REFRESH_TOKEN_EXPIRES_IN) * 1000,
  ),
});

const createAccessToken = (userId: string, sessionId: string): string =>
  jwt.sign({ sid: sessionId }, env.ACCESS_TOKEN_SECRET, {
    algorithm: "HS256",
    audience: AUTH_TOKEN_AUDIENCE,
    expiresIn: durationToSeconds(env.ACCESS_TOKEN_EXPIRES_IN),
    issuer: AUTH_TOKEN_ISSUER,
    subject: userId,
  });

const invalidCredentials = () =>
  new UnauthorizedError("Invalid email or password");
const invalidRefreshToken = () =>
  new UnauthorizedError("Refresh token is invalid or expired");

const auditSessionChange = async (
  transaction: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  data: {
    userId: string;
    sessionId: string;
    action: string;
    now: Date;
    metadata: RequestMetadata;
    before: Record<string, string | null>;
    after: Record<string, string | null>;
    reason: string;
  },
): Promise<void> => {
  await writeAuditLog(transaction, {
    actorUserId: data.userId,
    action: data.action,
    entityType: "AuthSession",
    entityId: data.sessionId,
    before: data.before,
    after: data.after,
    metadata: { reason: data.reason },
    ipAddress: data.metadata.ipAddress?.slice(0, 45),
    userAgent: data.metadata.userAgent?.slice(0, 512),
    requestId: data.metadata.requestId,
    occurredAt: data.now,
  });
};

const revokeActiveSessions = async (
  transaction: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  userId: string,
  now: Date,
): Promise<void> => {
  await transaction.authSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: now },
  });
};

export const loginUser = async (
  credentials: LoginInput,
  metadata: RequestMetadata,
) => {
  const user = await prisma.user.findUnique({
    where: { email: credentials.email },
    select: {
      id: true,
      email: true,
      employeeId: true,
      password: true,
      isActive: true,
      failedLoginAttempts: true,
      lockedUntil: true,
      mustChangePassword: true,
    },
  });

  const passwordMatches = user
    ? await bcrypt.compare(credentials.password, user.password)
    : (await bcrypt.hash(credentials.password, 12), false);
  const now = new Date();
  const accountLocked = Boolean(user?.lockedUntil && user.lockedUntil > now);

  if (!user || !passwordMatches || !user.isActive || accountLocked) {
    if (user && user.isActive && !accountLocked && !passwordMatches) {
      const lockedUntil = new Date(now.getTime() + ACCOUNT_LOCKOUT_MS);
      await prisma.$executeRaw`
        UPDATE "User"
        SET
          "failedLoginAttempts" = "failedLoginAttempts" + 1,
          "lockedUntil" = CASE
            WHEN "failedLoginAttempts" + 1 >= ${MAX_FAILED_LOGIN_ATTEMPTS}
              THEN ${lockedUntil}
            ELSE "lockedUntil"
          END,
          "updatedAt" = NOW()
        WHERE "id" = ${user.id}
      `;
    }

    throw invalidCredentials();
  }

  const sessionId = randomUUID();
  const refreshToken = createRefreshToken();
  const accessToken = createAccessToken(user.id, sessionId);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
      },
    }),
    prisma.authSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        refreshTokenHash: hashRefreshToken(refreshToken.value),
        expiresAt: refreshToken.expiresAt,
        ipAddress: metadata.ipAddress?.slice(0, 45),
        userAgent: metadata.userAgent?.slice(0, 512),
        lastUsedAt: now,
      },
    }),
  ]);

  return {
    accessToken,
    refreshToken: refreshToken.value,
    refreshExpiresAt: refreshToken.expiresAt,
    user: {
      id: user.id,
      email: user.email,
      employeeId: user.employeeId,
      mustChangePassword: user.mustChangePassword,
    },
  };
};

export const logoutUser = async (
  refreshToken: string | undefined,
  metadata: RequestMetadata,
): Promise<void> => {
  if (!refreshToken) return;

  await prisma.$transaction(async (transaction) => {
    const sessions = await transaction.$queryRaw<LockedSession[]>`
      SELECT "id", "userId", "expiresAt", "revokedAt", "replacedBySessionId"
      FROM "AuthSession"
      WHERE "refreshTokenHash" = ${hashRefreshToken(refreshToken)}
      FOR UPDATE
    `;
    const session = sessions[0];
    if (!session || session.revokedAt) return;

    const now = new Date();
    await transaction.authSession.update({
      where: { id: session.id },
      data: { revokedAt: now, lastUsedAt: now },
    });
    await auditSessionChange(transaction, {
      userId: session.userId,
      sessionId: session.id,
      action: "AUTH_SESSION_REVOKED",
      now,
      metadata,
      before: { revokedAt: null, replacedBySessionId: null },
      after: { revokedAt: now.toISOString(), replacedBySessionId: null },
      reason: "logout",
    });
  });
};

export const refreshSession = async (
  refreshToken: string,
  metadata: RequestMetadata,
) => {
  const tokenHash = hashRefreshToken(refreshToken);
  const now = new Date();

  const result = await prisma.$transaction(async (transaction) => {
    const sessions = await transaction.$queryRaw<LockedSession[]>`
      SELECT "id", "userId", "expiresAt", "revokedAt", "replacedBySessionId"
      FROM "AuthSession"
      WHERE "refreshTokenHash" = ${tokenHash}
      FOR UPDATE
    `;
    const session = sessions[0];
    if (!session) return { kind: "invalid" } as const;

    if (session.revokedAt || session.replacedBySessionId) {
      await revokeActiveSessions(transaction, session.userId, now);
      await auditSessionChange(transaction, {
        userId: session.userId,
        sessionId: session.id,
        action: "AUTH_REFRESH_TOKEN_REUSE",
        now,
        metadata,
        before: {
          revokedAt: session.revokedAt?.toISOString() ?? null,
          replacedBySessionId: session.replacedBySessionId,
        },
        after: {
          revokedAt: session.revokedAt?.toISOString() ?? now.toISOString(),
          replacedBySessionId: session.replacedBySessionId,
        },
        reason: "refresh_token_reuse_detected",
      });
      return {
        kind: "reuse",
        userId: session.userId,
        sessionId: session.id,
      } as const;
    }

    if (session.expiresAt <= now) {
      await transaction.authSession.update({
        where: { id: session.id },
        data: { revokedAt: now, lastUsedAt: now },
      });
      return { kind: "invalid" } as const;
    }

    const user = await transaction.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        email: true,
        employeeId: true,
        isActive: true,
        mustChangePassword: true,
      },
    });
    if (!user || !user.isActive) {
      await revokeActiveSessions(transaction, session.userId, now);
      if (user) {
        await auditSessionChange(transaction, {
          userId: user.id,
          sessionId: session.id,
          action: "AUTH_SESSION_REVOKED",
          now,
          metadata,
          before: { revokedAt: null, replacedBySessionId: null },
          after: { revokedAt: now.toISOString(), replacedBySessionId: null },
          reason: "inactive_account",
        });
      }
      return { kind: "invalid" } as const;
    }

    const nextSessionId = randomUUID();
    const nextRefreshToken = createRefreshToken();
    await transaction.authSession.create({
      data: {
        id: nextSessionId,
        userId: user.id,
        refreshTokenHash: hashRefreshToken(nextRefreshToken.value),
        expiresAt: nextRefreshToken.expiresAt,
        ipAddress: metadata.ipAddress?.slice(0, 45),
        userAgent: metadata.userAgent?.slice(0, 512),
        lastUsedAt: now,
      },
    });
    await transaction.authSession.update({
      where: { id: session.id },
      data: {
        revokedAt: now,
        replacedBySessionId: nextSessionId,
        lastUsedAt: now,
      },
    });
    await auditSessionChange(transaction, {
      userId: user.id,
      sessionId: session.id,
      action: "AUTH_SESSION_ROTATED",
      now,
      metadata,
      before: { revokedAt: null, replacedBySessionId: null },
      after: {
        revokedAt: now.toISOString(),
        replacedBySessionId: nextSessionId,
      },
      reason: "refresh_rotation",
    });

    return {
      kind: "success" as const,
      accessToken: createAccessToken(user.id, nextSessionId),
      refreshToken: nextRefreshToken.value,
      refreshExpiresAt: nextRefreshToken.expiresAt,
      user: {
        id: user.id,
        email: user.email,
        employeeId: user.employeeId,
        mustChangePassword: user.mustChangePassword,
      },
    };
  });

  if (result.kind === "reuse") {
    logger.warn(
      {
        userId: result.userId,
        sessionId: result.sessionId,
        requestId: metadata.requestId,
      },
      "Refresh token reuse detected; all active user sessions were revoked",
    );
    throw invalidRefreshToken();
  }
  if (result.kind !== "success") throw invalidRefreshToken();
  return result;
};
