import type { RequestHandler } from "express";
import { UnauthorizedError } from "../../common/errors/app-error.js";
import { asyncHandler } from "../../common/utils/async-handler.js";
import {
  getOrganizationSettings,
  updateOrganizationSettings,
} from "./organization.service.js";
import { updateOrganizationSettingsSchema } from "./organization.validation.js";

export const getSettings: RequestHandler = asyncHandler(async (_req, res) => {
  const settings = await getOrganizationSettings();
  res.status(200).json({ success: true, data: settings });
});

export const updateSettings: RequestHandler = asyncHandler(async (req, res) => {
  if (!req.auth) throw new UnauthorizedError("Authentication required");
  const input = updateOrganizationSettingsSchema.parse(req.body);
  const settings = await updateOrganizationSettings(input, {
    actorUserId: req.auth.userId,
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
    requestId: String(req.id),
  });
  res.status(200).json({ success: true, data: settings });
});
