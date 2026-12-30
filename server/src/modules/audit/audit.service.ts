import type { Prisma } from "../../../generated/prisma/client.js";

export type AuditRequestMetadata = {
  actorUserId: string | null;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
};

export type AuditEntry = Omit<Prisma.AuditLogUncheckedCreateInput, "id">;

export const writeAuditLog = async (
  transaction: Prisma.TransactionClient,
  entry: AuditEntry,
): Promise<void> => {
  await transaction.auditLog.create({ data: entry });
};
