import type { Request } from "express";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../common/errors/app-error.js";
import type { EmployeeRequestMetadata } from "./employee.service.js";

export const employeeRequestMetadata = (
  req: Request,
): EmployeeRequestMetadata => {
  if (!req.auth) throw new UnauthorizedError("Authentication required");
  if (!req.authorization) throw new ForbiddenError("Permission denied");
  return {
    actorUserId: req.auth.userId,
    actorEmployeeId: req.auth.employeeId,
    scopes: req.authorization.scopes,
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
    requestId: String(req.id),
  };
};
