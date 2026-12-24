export type AuthContext = {
  userId: string;
  sessionId: string;
  email: string;
  employeeId: string | null;
  mustChangePassword: boolean;
};

export type AuthorizationContext = {
  permission: string;
  scopes: {
    scopeType: "ALL" | "BRANCH" | "DEPARTMENT" | "SELF" | "DIRECT_REPORTS";
    scopeBranchId: string | null;
    scopeDepartmentId: string | null;
  }[];
};
