import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { UnauthorizedError } from "../errors/app-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import { env } from "../../config/env.js";
import { prisma } from "../../database/prisma.js";
import {
  ACCESS_COOKIE_NAME,
  AUTH_TOKEN_AUDIENCE,
  AUTH_TOKEN_ISSUER,
} from "../../modules/auth/auth.constants.js";

const authenticationRequired = () =>
  new UnauthorizedError("Authentication required");

export const requireAuth = (): RequestHandler =>
  asyncHandler(async (req, _res, next) => {
    const token = req.cookies[ACCESS_COOKIE_NAME];
    if (typeof token !== "string") throw authenticationRequired();

    let userId: string;
    let sessionId: string;
    try {
      const decoded = jwt.verify(token, env.ACCESS_TOKEN_SECRET, {
        algorithms: ["HS256"],
        audience: AUTH_TOKEN_AUDIENCE,
        issuer: AUTH_TOKEN_ISSUER,
      });
      if (typeof decoded === "string") throw authenticationRequired();

      const subject: unknown = decoded.sub;
      const session: unknown = decoded.sid;
      if (typeof subject !== "string" || typeof session !== "string") {
        throw authenticationRequired();
      }
      userId = subject;
      sessionId = session;
    } catch {
      throw authenticationRequired();
    }

    const session = await prisma.authSession.findUnique({
      where: { id: sessionId },
      select: {
        userId: true,
        revokedAt: true,
        expiresAt: true,
        replacedBySessionId: true,
        user: {
          select: {
            id: true,
            email: true,
            employeeId: true,
            isActive: true,
            mustChangePassword: true,
          },
        },
      },
    });

    if (
      !session ||
      session.userId !== userId ||
      session.revokedAt ||
      session.replacedBySessionId ||
      session.expiresAt <= new Date() ||
      !session.user.isActive
    ) {
      throw authenticationRequired();
    }

    req.auth = {
      userId: session.user.id,
      sessionId,
      email: session.user.email,
      employeeId: session.user.employeeId,
      mustChangePassword: session.user.mustChangePassword,
    };
    next();
  });
