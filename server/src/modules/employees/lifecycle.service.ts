import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../common/errors/app-error.js";
import type { AuthorizationContext } from "../../common/types/auth-context.js";
import { paginationMeta } from "../../common/utils/pagination.js";
import { employeeRecordScopeWhere } from "../access-control/employee-scope.js";
import { prisma } from "../../database/prisma.js";
import type { EmployeeRequestMetadata } from "./employee.service.js";
import {
  validateAssignmentSelection,
  type AssignmentSelection,
} from "./assignment.service.js";
import type {
  RehireEmployeeInput,
  SeparateEmployeeInput,
} from "./lifecycle.validation.js";

const assignmentSelect = {
  id: true,
  branchId: true,
  departmentId: true,
  designationId: true,
  jobGradeId: true,
  workLocationId: true,
  managerId: true,
  effectiveFrom: true,
  effectiveTo: true,
} as const;

const assignmentSnapshot = (assignment: {
  id: string;
  branchId: string | null;
  departmentId: string | null;
  designationId: string | null;
  jobGradeId: string | null;
  workLocationId: string | null;
  managerId: string | null;
  effectiveFrom: Date;
  effectiveTo: Date | null;
}) => ({
  id: assignment.id,
  branchId: assignment.branchId,
  departmentId: assignment.departmentId,
  designationId: assignment.designationId,
  jobGradeId: assignment.jobGradeId,
  workLocationId: assignment.workLocationId,
  managerId: assignment.managerId,
  effectiveFrom: assignment.effectiveFrom.toISOString(),
  effectiveTo: assignment.effectiveTo?.toISOString() ?? null,
});

const canAccessEmployeeWithLatestAssignment = (
  scopes: AuthorizationContext["scopes"],
  userEmployeeId: string | null,
  employeeId: string,
  assignment: AssignmentSelection | null,
): boolean =>
  scopes.some((scope) => {
    if (scope.scopeType === "ALL") return true;
    if (scope.scopeType === "SELF") return userEmployeeId === employeeId;
    if (scope.scopeType === "BRANCH") {
      return Boolean(
        assignment &&
        scope.scopeBranchId &&
        scope.scopeBranchId === assignment.branchId,
      );
    }
    if (scope.scopeType === "DEPARTMENT") {
      return Boolean(
        assignment &&
        scope.scopeDepartmentId &&
        scope.scopeDepartmentId === assignment.departmentId,
      );
    }
    if (scope.scopeType === "DIRECT_REPORTS") {
      return Boolean(
        assignment && userEmployeeId && assignment.managerId === userEmployeeId,
      );
    }
    return false;
  });

const findEmployeeForLifecycle = async (
  employeeId: string,
  metadata: EmployeeRequestMetadata,
) => {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: {
      id: true,
      employeeId: true,
      employmentStatus: true,
      employmentType: true,
      hireDate: true,
      separationType: true,
      separationReason: true,
      lastWorkingDate: true,
      assignments: {
        orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
        take: 1,
        select: {
          branchId: true,
          departmentId: true,
          managerId: true,
        },
      },
    },
  });
  const latestAssignment = employee?.assignments[0] ?? null;
  if (
    !employee ||
    !canAccessEmployeeWithLatestAssignment(
      metadata.scopes,
      metadata.actorEmployeeId,
      employee.id,
      latestAssignment,
    )
  ) {
    throw new NotFoundError("Employee not found");
  }
  return { ...employee, latestAssignment };
};

export const getEmployeeLifecycleHistory = async (
  employeeId: string,
  metadata: EmployeeRequestMetadata,
  page: number,
  limit: number,
) => {
  const employee = await findEmployeeForLifecycle(employeeId, metadata);
  const where = { employeeId: employee.id };
  const [events, total] = await Promise.all([
    prisma.employeeLifecycleEvent.findMany({
      where,
      orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        type: true,
        occurredAt: true,
        effectiveDate: true,
        notes: true,
        reason: true,
        fromAssignmentId: true,
        toAssignmentId: true,
        payload: true,
        createdAt: true,
      },
    }),
    prisma.employeeLifecycleEvent.count({ where }),
  ]);
  return { events, meta: paginationMeta(page, limit, total) };
};

export const separateEmployee = async (
  employeeId: string,
  input: SeparateEmployeeInput,
  metadata: EmployeeRequestMetadata,
) =>
  prisma.$transaction(async (transaction) => {
    const employee = await transaction.employee.findFirst({
      where: employeeRecordScopeWhere(
        metadata.scopes,
        metadata.actorEmployeeId,
        employeeId,
      ),
      select: {
        id: true,
        employeeId: true,
        employmentStatus: true,
        hireDate: true,
        separationType: true,
        separationReason: true,
        lastWorkingDate: true,
      },
    });
    if (!employee) throw new NotFoundError("Employee not found");
    if (employee.employmentStatus === "SEPARATED") {
      throw new ConflictError("Employee is already separated");
    }
    if (input.lastWorkingDate < employee.hireDate) {
      throw new ValidationError("Last working date cannot be before hire date");
    }

    await transaction.$queryRaw`SELECT "id" FROM "Employee" WHERE "id" = ${employee.id} FOR UPDATE`;
    const current = await transaction.employmentAssignment.findFirst({
      where: { employeeId: employee.id, effectiveTo: null },
      orderBy: { effectiveFrom: "desc" },
    });
    if (!current) throw new ConflictError("Employee has no current assignment");
    if (input.lastWorkingDate < current.effectiveFrom) {
      throw new ValidationError(
        "Last working date cannot be before the current assignment starts",
      );
    }

    const closedAssignment = await transaction.employmentAssignment.update({
      where: { id: current.id },
      data: { effectiveTo: input.lastWorkingDate },
      select: assignmentSelect,
    });
    const separatedEmployee = await transaction.employee.update({
      where: { id: employee.id },
      data: {
        employmentStatus: "SEPARATED",
        separationType: input.separationType,
        separationReason: input.separationReason,
        lastWorkingDate: input.lastWorkingDate,
      },
      select: {
        id: true,
        employeeId: true,
        employmentStatus: true,
        separationType: true,
        separationReason: true,
        lastWorkingDate: true,
      },
    });
    const event = await transaction.employeeLifecycleEvent.create({
      data: {
        employeeId: employee.id,
        type: input.separationType === "RESIGNED" ? "RESIGNED" : "TERMINATED",
        occurredAt: new Date(),
        effectiveDate: input.lastWorkingDate,
        notes: input.notes,
        reason: input.separationReason,
        createdByUserId: metadata.actorUserId,
        fromAssignmentId: current.id,
        payload: { separationType: input.separationType },
      },
      select: { id: true },
    });
    await transaction.auditLog.create({
      data: {
        actorUserId: metadata.actorUserId,
        action: "EMPLOYEE_SEPARATED",
        entityType: "Employee",
        entityId: employee.id,
        before: {
          employmentStatus: employee.employmentStatus,
          assignment: assignmentSnapshot(current),
        },
        after: {
          employmentStatus: separatedEmployee.employmentStatus,
          separationType: separatedEmployee.separationType,
          lastWorkingDate: separatedEmployee.lastWorkingDate?.toISOString(),
          assignment: assignmentSnapshot(closedAssignment),
          lifecycleEventId: event.id,
        },
        ipAddress: metadata.ipAddress?.slice(0, 45),
        userAgent: metadata.userAgent?.slice(0, 512),
        requestId: metadata.requestId,
      },
    });

    return {
      id: separatedEmployee.id,
      employeeId: separatedEmployee.employeeId,
      employmentStatus: separatedEmployee.employmentStatus,
      separationType: separatedEmployee.separationType,
      separationReason: separatedEmployee.separationReason,
      lastWorkingDate: separatedEmployee.lastWorkingDate,
      assignment: assignmentSnapshot(closedAssignment),
      lifecycleEventId: event.id,
    };
  });

export const rehireEmployee = async (
  employeeId: string,
  input: RehireEmployeeInput,
  metadata: EmployeeRequestMetadata,
) =>
  prisma.$transaction(async (transaction) => {
    const employee = await transaction.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        employeeId: true,
        employmentStatus: true,
        employmentType: true,
        separationType: true,
        separationReason: true,
        lastWorkingDate: true,
        assignments: {
          orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
          take: 1,
          select: assignmentSelect,
        },
      },
    });
    const previousAssignment = employee?.assignments[0] ?? null;
    if (
      !employee ||
      !canAccessEmployeeWithLatestAssignment(
        metadata.scopes,
        metadata.actorEmployeeId,
        employee.id,
        previousAssignment,
      )
    ) {
      throw new NotFoundError("Employee not found");
    }
    if (employee.employmentStatus !== "SEPARATED") {
      throw new ConflictError("Only a separated employee can be rehired");
    }
    if (!employee.lastWorkingDate || !employee.separationType) {
      throw new ConflictError("Employee separation details are incomplete");
    }
    if (input.effectiveDate <= employee.lastWorkingDate) {
      throw new ValidationError(
        "Rehire effective date must be after the last working date",
      );
    }

    await transaction.$queryRaw`SELECT "id" FROM "Employee" WHERE "id" = ${employee.id} FOR UPDATE`;
    const currentState = await transaction.employee.findUnique({
      where: { id: employee.id },
      select: { employmentStatus: true },
    });
    if (currentState?.employmentStatus !== "SEPARATED") {
      throw new ConflictError("Only a separated employee can be rehired");
    }
    const assignment: AssignmentSelection = {
      branchId:
        input.assignment.branchId === undefined
          ? (previousAssignment?.branchId ?? null)
          : input.assignment.branchId,
      departmentId:
        input.assignment.departmentId === undefined
          ? (previousAssignment?.departmentId ?? null)
          : input.assignment.departmentId,
      designationId:
        input.assignment.designationId === undefined
          ? (previousAssignment?.designationId ?? null)
          : input.assignment.designationId,
      jobGradeId:
        input.assignment.jobGradeId === undefined
          ? (previousAssignment?.jobGradeId ?? null)
          : input.assignment.jobGradeId,
      workLocationId:
        input.assignment.workLocationId === undefined
          ? (previousAssignment?.workLocationId ?? null)
          : input.assignment.workLocationId,
      managerId:
        input.assignment.managerId === undefined
          ? (previousAssignment?.managerId ?? null)
          : input.assignment.managerId,
    };
    await validateAssignmentSelection(transaction, assignment, employee.id);

    const newAssignment = await transaction.employmentAssignment.create({
      data: {
        employeeId: employee.id,
        ...assignment,
        effectiveFrom: input.effectiveDate,
      },
      select: assignmentSelect,
    });
    const previousSeparation = {
      separationType: employee.separationType,
      separationReason: employee.separationReason,
      lastWorkingDate: employee.lastWorkingDate.toISOString(),
    };
    const rehiredEmployee = await transaction.employee.update({
      where: { id: employee.id },
      data: {
        employmentStatus: input.employmentStatus,
        employmentType: input.employmentType ?? employee.employmentType,
        separationType: null,
        separationReason: null,
        lastWorkingDate: null,
      },
      select: {
        id: true,
        employeeId: true,
        employmentStatus: true,
        employmentType: true,
      },
    });
    const event = await transaction.employeeLifecycleEvent.create({
      data: {
        employeeId: employee.id,
        type: "REHIRED",
        occurredAt: new Date(),
        effectiveDate: input.effectiveDate,
        reason: input.reason,
        notes: input.notes,
        createdByUserId: metadata.actorUserId,
        fromAssignmentId: previousAssignment?.id,
        toAssignmentId: newAssignment.id,
        payload: { previousSeparation },
      },
      select: { id: true },
    });
    await transaction.auditLog.create({
      data: {
        actorUserId: metadata.actorUserId,
        action: "EMPLOYEE_REHIRED",
        entityType: "Employee",
        entityId: employee.id,
        before: {
          employmentStatus: employee.employmentStatus,
          ...previousSeparation,
          assignment: previousAssignment
            ? assignmentSnapshot(previousAssignment)
            : null,
        },
        after: {
          employmentStatus: rehiredEmployee.employmentStatus,
          employmentType: rehiredEmployee.employmentType,
          assignment: assignmentSnapshot(newAssignment),
          lifecycleEventId: event.id,
        },
        ipAddress: metadata.ipAddress?.slice(0, 45),
        userAgent: metadata.userAgent?.slice(0, 512),
        requestId: metadata.requestId,
      },
    });

    return {
      id: rehiredEmployee.id,
      employeeId: rehiredEmployee.employeeId,
      employmentStatus: rehiredEmployee.employmentStatus,
      employmentType: rehiredEmployee.employmentType,
      assignment: assignmentSnapshot(newAssignment),
      lifecycleEventId: event.id,
    };
  });
