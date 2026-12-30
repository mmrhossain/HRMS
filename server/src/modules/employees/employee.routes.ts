import { Router } from "express";
import { requireAuth } from "../../common/middleware/require-auth.middleware.js";
import { requireSameOrigin } from "../../common/middleware/require-same-origin.middleware.js";
import { requirePermission } from "../access-control/authorization.middleware.js";
import { create, getById, updateProfile } from "./employee.controller.js";
import { getHistory, transfer } from "./assignment.controller.js";
import {
  getHistory as getLifecycleHistory,
  rehire,
  separate,
} from "./lifecycle.controller.js";

export const employeeRoutes = Router();

employeeRoutes.post(
  "/",
  requireAuth(),
  requireSameOrigin,
  requirePermission("employee.create"),
  create,
);
employeeRoutes.get(
  "/:id",
  requireAuth(),
  requirePermission("employee.read"),
  getById,
);
employeeRoutes.patch(
  "/:id/profile",
  requireAuth(),
  requireSameOrigin,
  requirePermission("employee.update"),
  updateProfile,
);
employeeRoutes.get(
  "/:id/assignments",
  requireAuth(),
  requirePermission("employee.read"),
  getHistory,
);
employeeRoutes.post(
  "/:id/assignments",
  requireAuth(),
  requireSameOrigin,
  requirePermission("employee.update"),
  transfer,
);
employeeRoutes.get(
  "/:id/lifecycle-events",
  requireAuth(),
  requirePermission("employee.read"),
  getLifecycleHistory,
);
employeeRoutes.post(
  "/:id/separation",
  requireAuth(),
  requireSameOrigin,
  requirePermission("employee.update"),
  separate,
);
employeeRoutes.post(
  "/:id/rehire",
  requireAuth(),
  requireSameOrigin,
  requirePermission("employee.update"),
  rehire,
);
