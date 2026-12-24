import type { AuthorizationContext } from "../../common/types/auth-context.js";
import { prisma } from "../../database/prisma.js";

export const getPermissionAuthorization = async (
  userId: string,
  permission: string,
): Promise<AuthorizationContext | null> => {
  const assignments = await prisma.userRole.findMany({
    where: {
      userId,
      role: {
        rolePermissions: {
          some: { permission: { key: permission } },
        },
      },
    },
    select: {
      scopeType: true,
      scopeBranchId: true,
      scopeDepartmentId: true,
    },
  });

  if (assignments.length === 0) return null;
  return { permission, scopes: assignments };
};
