import { Router } from "express";
import { requireAuth } from "../../common/middleware/require-auth.middleware.js";
import { requireSameOrigin } from "../../common/middleware/require-same-origin.middleware.js";
import { requirePermission } from "../access-control/authorization.middleware.js";
import { getSettings, updateSettings } from "./organization.controller.js";
import { createMasterDataHandlers } from "./organization-master.controller.js";
import {
  branchCreateSchema,
  branchUpdateSchema,
  departmentListQuerySchema,
  departmentCreateSchema,
  departmentUpdateSchema,
  designationCreateSchema,
  designationUpdateSchema,
  jobGradeCreateSchema,
  jobGradeUpdateSchema,
  workLocationCreateSchema,
  workLocationUpdateSchema,
  masterListQuerySchema,
} from "./organization-master.validation.js";
import type { MasterDataResource } from "./organization-master.service.js";
import type {
  MasterListQuery,
  MasterRecordInput,
} from "./organization-master.validation.js";

export const organizationRoutes = Router();

organizationRoutes.get(
  "/settings",
  requireAuth(),
  requirePermission("organization.read"),
  getSettings,
);
organizationRoutes.patch(
  "/settings",
  requireAuth(),
  requireSameOrigin,
  requirePermission("organization.manage"),
  updateSettings,
);

const createMasterDataRouter = (
  resource: MasterDataResource,
  listSchema: { parse: (value: unknown) => MasterListQuery },
  createSchema: { parse: (value: unknown) => MasterRecordInput },
  updateSchema: { parse: (value: unknown) => MasterRecordInput },
) => {
  const handlers = createMasterDataHandlers(
    resource,
    (value) => listSchema.parse(value),
    (value) => createSchema.parse(value),
    (value) => updateSchema.parse(value),
  );
  const router = Router();

  router.get(
    "/",
    requireAuth(),
    requirePermission("organization.read"),
    handlers.list,
  );
  router.get(
    "/:id",
    requireAuth(),
    requirePermission("organization.read"),
    handlers.get,
  );
  router.post(
    "/",
    requireAuth(),
    requireSameOrigin,
    requirePermission("organization.manage"),
    handlers.create,
  );
  router.patch(
    "/:id",
    requireAuth(),
    requireSameOrigin,
    requirePermission("organization.manage"),
    handlers.update,
  );
  router.delete(
    "/:id",
    requireAuth(),
    requireSameOrigin,
    requirePermission("organization.manage"),
    handlers.deactivate,
  );
  return router;
};

organizationRoutes.use(
  "/branches",
  createMasterDataRouter(
    "branches",
    masterListQuerySchema,
    branchCreateSchema,
    branchUpdateSchema,
  ),
);
organizationRoutes.use(
  "/departments",
  createMasterDataRouter(
    "departments",
    departmentListQuerySchema,
    departmentCreateSchema,
    departmentUpdateSchema,
  ),
);
organizationRoutes.use(
  "/designations",
  createMasterDataRouter(
    "designations",
    masterListQuerySchema,
    designationCreateSchema,
    designationUpdateSchema,
  ),
);
organizationRoutes.use(
  "/job-grades",
  createMasterDataRouter(
    "jobGrades",
    masterListQuerySchema,
    jobGradeCreateSchema,
    jobGradeUpdateSchema,
  ),
);
organizationRoutes.use(
  "/work-locations",
  createMasterDataRouter(
    "workLocations",
    masterListQuerySchema,
    workLocationCreateSchema,
    workLocationUpdateSchema,
  ),
);
