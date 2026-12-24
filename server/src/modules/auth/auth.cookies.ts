import type { CookieOptions, Response } from "express";
import { env } from "../../config/env.js";
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
} from "./auth.constants.js";

type AuthCookieValues = {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
};

const baseCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: env.COOKIE_SAME_SITE,
  ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
};

export const setAuthCookies = (
  res: Response,
  values: AuthCookieValues,
): void => {
  const accessTokenMs = envDurationMilliseconds(env.ACCESS_TOKEN_EXPIRES_IN);
  const refreshTokenMs = envDurationMilliseconds(env.REFRESH_TOKEN_EXPIRES_IN);

  res.cookie(ACCESS_COOKIE_NAME, values.accessToken, {
    ...baseCookieOptions,
    path: "/",
    maxAge: accessTokenMs,
  });
  res.cookie(REFRESH_COOKIE_NAME, values.refreshToken, {
    ...baseCookieOptions,
    path: REFRESH_COOKIE_PATH,
    maxAge: refreshTokenMs,
    expires: values.refreshExpiresAt,
  });
};

export const clearAuthCookies = (res: Response): void => {
  res.clearCookie(ACCESS_COOKIE_NAME, { ...baseCookieOptions, path: "/" });
  res.clearCookie(REFRESH_COOKIE_NAME, {
    ...baseCookieOptions,
    path: REFRESH_COOKIE_PATH,
  });
};

const envDurationMilliseconds = (duration: string): number => {
  const match = /^([1-9]\d*)([smhd])$/.exec(duration);
  if (!match) throw new Error("Invalid token duration configuration");

  const unitMs = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 }[
    match[2] as "s" | "m" | "h" | "d"
  ];
  return Number(match[1]) * unitMs;
};
