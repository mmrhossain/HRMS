import { NotFoundError } from "../../common/errors/app-error.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { prisma } from "../../database/prisma.js";
import type { UpdateOrganizationSettingsInput } from "./organization.validation.js";

type RequestMetadata = {
  actorUserId: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
};

const organizationSettingsSelect = {
  id: true,
  name: true,
  legalName: true,
  timezone: true,
  defaultCurrency: true,
  weekendDays: true,
  fiscalYearStartMonth: true,
  logoKey: true,
  updatedAt: true,
} as const;

export const getOrganizationSettings = async () => {
  const organization = await prisma.organization.findFirst({
    select: organizationSettingsSelect,
  });
  if (!organization) throw new NotFoundError("Organization settings not found");
  return organization;
};

export const updateOrganizationSettings = async (
  input: UpdateOrganizationSettingsInput,
  metadata: RequestMetadata,
) =>
  prisma.$transaction(async (transaction) => {
    const current = await transaction.organization.findFirst({
      select: organizationSettingsSelect,
    });
    if (!current) throw new NotFoundError("Organization settings not found");

    const updated = await transaction.organization.update({
      where: { id: current.id },
      data: input,
      select: organizationSettingsSelect,
    });

    await writeAuditLog(transaction, {
      actorUserId: metadata.actorUserId,
      action: "ORGANIZATION_SETTINGS_UPDATED",
      entityType: "Organization",
      entityId: current.id,
      before: current,
      after: updated,
      ipAddress: metadata.ipAddress?.slice(0, 45),
      userAgent: metadata.userAgent?.slice(0, 512),
      requestId: metadata.requestId,
    });

    return updated;
  });
