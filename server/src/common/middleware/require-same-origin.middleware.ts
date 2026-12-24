import type { RequestHandler } from "express";
import { ForbiddenError } from "../errors/app-error.js";
import { env } from "../../config/env.js";

const allowedOrigin = new URL(env.CLIENT_URL).origin;

export const requireSameOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get("origin");
  if (!origin) {
    next(new ForbiddenError("A valid request origin is required"));
    return;
  }

  try {
    if (new URL(origin).origin !== allowedOrigin) {
      next(new ForbiddenError("Cross-origin request is not allowed"));
      return;
    }
  } catch {
    next(new ForbiddenError("A valid request origin is required"));
    return;
  }

  next();
};
