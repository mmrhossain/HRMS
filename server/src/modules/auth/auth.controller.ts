import type { RequestHandler } from "express";
import { UnauthorizedError } from "../../common/errors/app-error.js";
import { asyncHandler } from "../../common/utils/async-handler.js";
import { loginSchema } from "./auth.validation.js";
import { REFRESH_COOKIE_NAME } from "./auth.constants.js";
import { clearAuthCookies, setAuthCookies } from "./auth.cookies.js";
import { loginUser, logoutUser, refreshSession } from "./auth.service.js";

export const login: RequestHandler = asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const result = await loginUser(input, {
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
    requestId: String(req.id),
  });
  setAuthCookies(res, result);

  res.status(200).json({
    success: true,
    data: { user: result.user },
  });
});

export const logout: RequestHandler = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies[REFRESH_COOKIE_NAME];
  await logoutUser(
    typeof refreshToken === "string" ? refreshToken : undefined,
    {
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
      requestId: String(req.id),
    },
  );

  clearAuthCookies(res);
  res.status(200).json({ success: true, data: { loggedOut: true } });
});

export const refresh: RequestHandler = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies[REFRESH_COOKIE_NAME];
  if (typeof refreshToken !== "string") {
    throw new UnauthorizedError("Refresh token is invalid or expired");
  }

  const result = await refreshSession(refreshToken, {
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
    requestId: String(req.id),
  });
  setAuthCookies(res, result);

  res.status(200).json({
    success: true,
    data: { user: result.user },
  });
});

export const me: RequestHandler = (req, res, next) => {
  if (!req.auth) {
    next(new UnauthorizedError("Authentication required"));
    return;
  }

  res.status(200).json({
    success: true,
    data: {
      user: {
        id: req.auth.userId,
        email: req.auth.email,
        employeeId: req.auth.employeeId,
        mustChangePassword: req.auth.mustChangePassword,
      },
    },
  });
};
