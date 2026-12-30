import {
  ForbiddenError,
  NotFoundError,
} from "../../common/errors/app-error.js";
import type { AuthorizationContext } from "../../common/types/auth-context.js";
import { generateEmployeeId } from "../../common/utils/employee-id.js";
import {
  canCreateEmployeeInScope,
  employeeRecordScopeWhere,
} from "../access-control/employee-scope.js";
import { prisma } from "../../database/prisma.js";
import { validateAssignmentSelection } from "./assignment.service.js";
import type {
  CreateEmployeeInput,
  UpdateEmployeeProfileInput,
} from "./employee.validation.js";

export type EmployeeRequestMetadata = {
  actorUserId: string;
  actorEmployeeId: string | null;
  scopes: AuthorizationContext["scopes"];
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
};

const asAuditProfile = (profile: {
  firstName: string;
  middleName: string | null;
  lastName: string;
  personalEmail: string | null;
  workEmail: string | null;
  phone: string | null;
  dateOfBirth: Date | null;
}) => ({
  firstName: profile.firstName,
  middleName: profile.middleName,
  lastName: profile.lastName,
  personalEmail: profile.personalEmail,
  workEmail: profile.workEmail,
  phone: profile.phone,
  dateOfBirth: profile.dateOfBirth?.toISOString() ?? null,
});

const employeeProfileSelect = {
  id: true,
  firstName: true,
  middleName: true,
  lastName: true,
  personalEmail: true,
  workEmail: true,
  phone: true,
  dateOfBirth: true,
  createdAt: true,
  updatedAt: true,
} as const;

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
  createdAt: true,
  updatedAt: true,
} as const;

export const createEmployee = async (
  input: CreateEmployeeInput,
  metadata: EmployeeRequestMetadata,
) => {
  return prisma.$transaction(async (transaction) => {
    if (!canCreateEmployeeInScope(metadata.scopes, input.assignment)) {
      throw new ForbiddenError(
        "Employee creation is outside your assigned scope",
      );
    }
    await validateAssignmentSelection(transaction, input.assignment);

    const employeeNumber = await generateEmployeeId(transaction);
    const employee = await transaction.employee.create({
      data: {
        employeeId: employeeNumber,
        employmentType: input.employmentType,
        hireDate: input.hireDate,
        probationEndDate: input.probationEndDate,
        confirmationDate: input.confirmationDate,
      },
      select: { id: true, employeeId: true, employmentStatus: true },
    });

    const profile = await transaction.employeeProfile.create({
      data: {
        employeeId: employee.id,
        firstName: input.profile.firstName,
        middleName: input.profile.middleName,
        lastName: input.profile.lastName,
        personalEmail: input.profile.personalEmail,
        workEmail: input.profile.workEmail,
        phone: input.profile.phone,
        dateOfBirth: input.profile.dateOfBirth,
      },
      select: employeeProfileSelect,
    });
    const assignment = await transaction.employmentAssignment.create({
      data: {
        employeeId: employee.id,
        branchId: input.assignment.branchId,
        departmentId: input.assignment.departmentId,
        designationId: input.assignment.designationId,
        jobGradeId: input.assignment.jobGradeId,
        workLocationId: input.assignment.workLocationId,
        managerId: input.assignment.managerId,
        effectiveFrom: input.hireDate,
      },
      select: assignmentSelect,
    });
    const lifecycleEvent = await transaction.employeeLifecycleEvent.create({
      data: {
        employeeId: employee.id,
        type: "HIRED",
        occurredAt: new Date(),
        effectiveDate: input.hireDate,
        createdByUserId: metadata.actorUserId,
        toAssignmentId: assignment.id,
      },
      select: { id: true },
    });

    await transaction.auditLog.create({
      data: {
        actorUserId: metadata.actorUserId,
        action: "EMPLOYEE_CREATED",
        entityType: "Employee",
        entityId: employee.id,
        after: {
          employeeId: employee.employeeId,
          profileId: profile.id,
          assignmentId: assignment.id,
          lifecycleEventId: lifecycleEvent.id,
        },
        ipAddress: metadata.ipAddress?.slice(0, 45),
        userAgent: metadata.userAgent?.slice(0, 512),
        requestId: metadata.requestId,
      },
    });

    return {
      ...employee,
      employmentType: input.employmentType,
      hireDate: input.hireDate,
      probationEndDate: input.probationEndDate ?? null,
      confirmationDate: input.confirmationDate ?? null,
      profile,
      assignment,
    };
  });
};

export const getEmployee = async (
  employeeId: string,
  metadata: EmployeeRequestMetadata,
) => {
  const employee = await prisma.employee.findFirst({
    where: employeeRecordScopeWhere(
      metadata.scopes,
      metadata.actorEmployeeId,
      employeeId,
    ),
    select: {
      id: true,
      employeeId: true,
      employmentStatus: true,
      employmentType: true,
      hireDate: true,
      probationEndDate: true,
      confirmationDate: true,
      profile: { select: employeeProfileSelect },
      assignments: {
        where: { effectiveTo: null },
        take: 1,
        select: assignmentSelect,
      },
    },
  });
  if (!employee) throw new NotFoundError("Employee not found");
  return employee;
};

export const updateEmployeeProfile = async (
  employeeId: string,
  input: UpdateEmployeeProfileInput,
  metadata: EmployeeRequestMetadata,
) =>
  prisma.$transaction(async (transaction) => {
    const employee = await transaction.employee.findFirst({
      where: employeeRecordScopeWhere(
        metadata.scopes,
        metadata.actorEmployeeId,
        employeeId,
      ),
      select: { profile: true },
    });
    if (!employee) throw new NotFoundError("Employee not found");
    if (!employee.profile)
      throw new NotFoundError("Employee profile not found");

    const updated = await transaction.employeeProfile.update({
      where: { id: employee.profile.id },
      data: input,
      select: employeeProfileSelect,
    });
    await transaction.auditLog.create({
      data: {
        actorUserId: metadata.actorUserId,
        action: "EMPLOYEE_PROFILE_UPDATED",
        entityType: "EmployeeProfile",
        entityId: updated.id,
        before: asAuditProfile(employee.profile),
        after: asAuditProfile(updated),
        ipAddress: metadata.ipAddress?.slice(0, 45),
        userAgent: metadata.userAgent?.slice(0, 512),
        requestId: metadata.requestId,
      },
    });

    return updated;
  });
