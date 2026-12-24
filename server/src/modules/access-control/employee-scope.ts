import type { Prisma } from "../../../generated/prisma/client.js";
import type { AuthorizationContext } from "../../common/types/auth-context.js";

export const employeeScopeWhere = (
  scopes: AuthorizationContext["scopes"],
  employeeId: string | null,
): Prisma.EmployeeWhereInput => {
  if (scopes.some((scope) => scope.scopeType === "ALL")) return {};

  const allowedScopes: Prisma.EmployeeWhereInput[] = [];
  for (const scope of scopes) {
    if (scope.scopeType === "SELF" && employeeId) {
      allowedScopes.push({ id: employeeId });
    }
    if (scope.scopeType === "DIRECT_REPORTS" && employeeId) {
      allowedScopes.push({
        assignments: {
          some: { effectiveTo: null, managerId: employeeId },
        },
      });
    }
    if (scope.scopeType === "BRANCH" && scope.scopeBranchId) {
      allowedScopes.push({
        assignments: {
          some: { effectiveTo: null, branchId: scope.scopeBranchId },
        },
      });
    }
    if (scope.scopeType === "DEPARTMENT" && scope.scopeDepartmentId) {
      allowedScopes.push({
        assignments: {
          some: { effectiveTo: null, departmentId: scope.scopeDepartmentId },
        },
      });
    }
  }

  return allowedScopes.length > 0 ? { OR: allowedScopes } : { id: { in: [] } };
};

export const employeeRecordScopeWhere = (
  scopes: AuthorizationContext["scopes"],
  employeeId: string | null,
  targetEmployeeId: string,
): Prisma.EmployeeWhereInput => ({
  AND: [{ id: targetEmployeeId }, employeeScopeWhere(scopes, employeeId)],
});
