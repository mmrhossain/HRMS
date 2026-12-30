import type { Prisma } from "../../../generated/prisma/client.js";
import { paginationMeta } from "../../common/utils/pagination.js";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../common/errors/app-error.js";
import { employeeRecordScopeWhere } from "../access-control/employee-scope.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { prisma } from "../../database/prisma.js";
import type { EmployeeRequestMetadata } from "./employee.service.js";
import type { TransferAssignmentInput } from "./assignment.validation.js";

export type AssignmentSelection = {
  branchId?: string | null;
  departmentId?: string | null;
  designationId?: string | null;
  jobGradeId?: string | null;
  workLocationId?: string | null;
  managerId?: string | null;
};

const validateMasterRecord = async (
  id: string | null | undefined,
  label: string,
  find: (id: string) => Promise<{ isActive: boolean } | null>,
): Promise<void> => {
  if (!id) return;
  const record = await find(id);
  if (!record) throw new NotFoundError(`${label} not found`);
  if (!record.isActive) throw new ConflictError(`${label} must be active`);
};

export const validateAssignmentSelection = async (
  transaction: Prisma.TransactionClient,
  input: AssignmentSelection,
  employeeId?: string,
): Promise<void> => {
  await validateMasterRecord(input.branchId, "Branch", async (id) =>
    transaction.branch.findUnique({
      where: { id },
      select: { isActive: true },
    }),
  );
  const department = input.departmentId
    ? await transaction.department.findUnique({
        where: { id: input.departmentId },
        select: { isActive: true, branchId: true },
      })
    : null;
  if (input.departmentId && !department) {
    throw new NotFoundError("Department not found");
  }
  if (department && !department.isActive) {
    throw new ConflictError("Department must be active");
  }
  if (department?.branchId && department.branchId !== input.branchId) {
    throw new ValidationError(
      "The selected department does not belong to the selected branch",
    );
  }

  await validateMasterRecord(input.designationId, "Designation", async (id) =>
    transaction.designation.findUnique({
      where: { id },
      select: { isActive: true },
    }),
  );
  await validateMasterRecord(input.jobGradeId, "Job grade", async (id) =>
    transaction.jobGrade.findUnique({
      where: { id },
      select: { isActive: true },
    }),
  );
  await validateMasterRecord(
    input.workLocationId,
    "Work location",
    async (id) =>
      transaction.workLocation.findUnique({
        where: { id },
        select: { isActive: true },
      }),
  );

  if (!input.managerId) return;
  if (employeeId && input.managerId === employeeId) {
    throw new ValidationError("An employee cannot manage their own assignment");
  }
  const manager = await transaction.employee.findUnique({
    where: { id: input.managerId },
    select: { employmentStatus: true },
  });
  if (!manager) throw new NotFoundError("Manager employee not found");
  if (manager.employmentStatus === "SEPARATED") {
    throw new ConflictError(
      "A separated employee cannot be assigned as manager",
    );
  }
};

const dayBefore = (date: Date): Date => {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() - 1);
  return result;
};

const assignmentAuditValue = (assignment: {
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

export const getEmployeeAssignmentHistory = async (
  employeeId: string,
  metadata: EmployeeRequestMetadata,
  page: number,
  limit: number,
) => {
  const employee = await prisma.employee.findFirst({
    where: employeeRecordScopeWhere(
      metadata.scopes,
      metadata.actorEmployeeId,
      employeeId,
    ),
    select: { id: true, employeeId: true },
  });
  if (!employee) throw new NotFoundError("Employee not found");

  const where = { employeeId: employee.id };
  const [assignments, total] = await Promise.all([
    prisma.employmentAssignment.findMany({
      where,
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        branchId: true,
        departmentId: true,
        designationId: true,
        jobGradeId: true,
        workLocationId: true,
        managerId: true,
        effectiveFrom: true,
        effectiveTo: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.employmentAssignment.count({ where }),
  ]);
  return { assignments, meta: paginationMeta(page, limit, total) };
};

export const transferEmployeeAssignment = async (
  employeeId: string,
  input: TransferAssignmentInput,
  metadata: EmployeeRequestMetadata,
) =>
  prisma.$transaction(async (transaction) => {
    const employee = await transaction.employee.findFirst({
      where: employeeRecordScopeWhere(
        metadata.scopes,
        metadata.actorEmployeeId,
        employeeId,
      ),
      select: { id: true, employeeId: true, employmentStatus: true },
    });
    if (!employee) throw new NotFoundError("Employee not found");
    if (employee.employmentStatus === "SEPARATED") {
      throw new ConflictError(
        "A separated employee cannot receive an assignment",
      );
    }

    await transaction.$queryRaw`SELECT "id" FROM "Employee" WHERE "id" = ${employee.id} FOR UPDATE`;

    const current = await transaction.employmentAssignment.findFirst({
      where: { employeeId: employee.id, effectiveTo: null },
      orderBy: { effectiveFrom: "desc" },
    });
    if (!current) throw new ConflictError("Employee has no current assignment");
    if (input.effectiveDate <= current.effectiveFrom) {
      throw new ValidationError(
        "Assignment effective date must be after the current assignment start date",
      );
    }

    const nextAssignment = {
      branchId:
        input.assignment.branchId === undefined
          ? current.branchId
          : input.assignment.branchId,
      departmentId:
        input.assignment.departmentId === undefined
          ? current.departmentId
          : input.assignment.departmentId,
      designationId:
        input.assignment.designationId === undefined
          ? current.designationId
          : input.assignment.designationId,
      jobGradeId:
        input.assignment.jobGradeId === undefined
          ? current.jobGradeId
          : input.assignment.jobGradeId,
      workLocationId:
        input.assignment.workLocationId === undefined
          ? current.workLocationId
          : input.assignment.workLocationId,
      managerId:
        input.assignment.managerId === undefined
          ? current.managerId
          : input.assignment.managerId,
    };
    if (
      Object.entries(nextAssignment).every(
        ([key, value]) => value === current[key as keyof typeof current],
      )
    ) {
      throw new ConflictError(
        "The new assignment must change at least one field",
      );
    }
    await validateAssignmentSelection(transaction, nextAssignment, employee.id);

    const previous = await transaction.employmentAssignment.update({
      where: { id: current.id },
      data: { effectiveTo: dayBefore(input.effectiveDate) },
    });
    const assignment = await transaction.employmentAssignment.create({
      data: {
        employeeId: employee.id,
        ...nextAssignment,
        effectiveFrom: input.effectiveDate,
      },
    });
    const lifecycleEvent = await transaction.employeeLifecycleEvent.create({
      data: {
        employeeId: employee.id,
        type: input.type,
        occurredAt: new Date(),
        effectiveDate: input.effectiveDate,
        notes: input.notes,
        reason: input.reason,
        createdByUserId: metadata.actorUserId,
        fromAssignmentId: previous.id,
        toAssignmentId: assignment.id,
      },
      select: { id: true },
    });
    await writeAuditLog(transaction, {
      actorUserId: metadata.actorUserId,
      action:
        input.type === "PROMOTED"
          ? "EMPLOYEE_PROMOTED"
          : "EMPLOYEE_TRANSFERRED",
      entityType: "EmploymentAssignment",
      entityId: assignment.id,
      before: assignmentAuditValue(current),
      after: {
        ...assignmentAuditValue(assignment),
        previousAssignmentId: previous.id,
        lifecycleEventId: lifecycleEvent.id,
      },
      ipAddress: metadata.ipAddress?.slice(0, 45),
      userAgent: metadata.userAgent?.slice(0, 512),
      requestId: metadata.requestId,
    });

    return {
      employeeId: employee.employeeId,
      previousAssignment: assignmentAuditValue(previous),
      assignment: assignmentAuditValue(assignment),
      lifecycleEventId: lifecycleEvent.id,
    };
  });
