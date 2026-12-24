import type { RequestHandler } from "express";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../common/errors/app-error.js";
import { asyncHandler } from "../../common/utils/async-handler.js";
import { getPermissionAuthorization } from "./authorization.service.js";

export const requirePermission = (permission: string): RequestHandler =>
  asyncHandler(async (req, _res, next) => {
    if (!req.auth) throw new UnauthorizedError("Authentication required");

    const authorization = await getPermissionAuthorization(
      req.auth.userId,
      permission,
    );
    if (!authorization) throw new ForbiddenError("Permission denied");

    req.authorization = authorization;
    next();
  });
