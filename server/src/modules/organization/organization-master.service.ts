import { ConflictError, NotFoundError } from "../../common/errors/app-error.js";
import { paginationMeta } from "../../common/utils/pagination.js";
import { prisma } from "../../database/prisma.js";
import { writeAuditLog } from "../audit/audit.service.js";
import type {
  MasterListQuery,
  MasterRecordInput,
} from "./organization-master.validation.js";

type MasterListResult = {
  items: unknown[];
  meta: ReturnType<typeof paginationMeta>;
};

const listPage = async <T>(
  query: MasterListQuery,
  list: () => Promise<T[]>,
  count: () => Promise<number>,
): Promise<{ items: T[]; meta: ReturnType<typeof paginationMeta> }> => {
  const [items, total] = await Promise.all([list(), count()]);
  return {
    items,
    meta: paginationMeta(query.page, query.limit, total),
  };
};

const textFilter = (query: MasterListQuery) =>
  query.search
    ? {
        OR: [
          { name: { contains: query.search, mode: "insensitive" as const } },
          { code: { contains: query.search, mode: "insensitive" as const } },
        ],
      }
    : {};

const activeFilter = (query: MasterListQuery) =>
  query.isActive === undefined ? {} : { isActive: query.isActive };

export const masterDataServices = {
  branches: {
    list: (query: MasterListQuery) => {
      const where = { ...textFilter(query), ...activeFilter(query) };
      return listPage(
        query,
        () =>
          prisma.branch.findMany({
            where,
            skip: (query.page - 1) * query.limit,
            take: query.limit,
            orderBy: [{ name: "asc" }, { id: "asc" }],
          }),
        () => prisma.branch.count({ where }),
      );
    },
    get: async (id: string) => {
      const record = await prisma.branch.findUnique({ where: { id } });
      if (!record) throw new NotFoundError("Branch not found");
      return record;
    },
    create: (input: MasterRecordInput, metadata: MasterRequestMetadata) =>
      prisma.$transaction(async (transaction) => {
        const record = await transaction.branch.create({
          data: {
            name: required(input.name),
            code: required(input.code),
            ...(input.isActive === undefined
              ? {}
              : { isActive: input.isActive }),
          },
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "BRANCH_CREATED",
          "Branch",
          record.id,
          null,
          record,
        );
        return record;
      }),
    update: (
      id: string,
      input: MasterRecordInput,
      metadata: MasterRequestMetadata,
    ) =>
      prisma.$transaction(async (transaction) => {
        const before = await transaction.branch.findUnique({ where: { id } });
        if (!before) throw new NotFoundError("Branch not found");
        const record = await transaction.branch.update({
          where: { id },
          data: input,
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "BRANCH_UPDATED",
          "Branch",
          id,
          before,
          record,
        );
        return record;
      }),
    deactivate: (id: string, metadata: MasterRequestMetadata) =>
      prisma.$transaction(async (transaction) => {
        const before = await transaction.branch.findUnique({ where: { id } });
        if (!before) throw new NotFoundError("Branch not found");
        const record = await transaction.branch.update({
          where: { id },
          data: { isActive: false },
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "BRANCH_DEACTIVATED",
          "Branch",
          id,
          before,
          record,
        );
        return record;
      }),
  },
  departments: {
    list: (query: MasterListQuery) => {
      const where = {
        ...textFilter(query),
        ...activeFilter(query),
        ...(query.branchId ? { branchId: query.branchId } : {}),
      };
      return listPage(
        query,
        () =>
          prisma.department.findMany({
            where,
            skip: (query.page - 1) * query.limit,
            take: query.limit,
            orderBy: [{ name: "asc" }, { id: "asc" }],
          }),
        () => prisma.department.count({ where }),
      );
    },
    get: async (id: string) => {
      const record = await prisma.department.findUnique({ where: { id } });
      if (!record) throw new NotFoundError("Department not found");
      return record;
    },
    create: async (
      input: MasterRecordInput,
      metadata: MasterRequestMetadata,
    ) => {
      await validateDepartmentBranch(input.branchId);
      return prisma.$transaction(async (transaction) => {
        const record = await transaction.department.create({
          data: {
            name: required(input.name),
            code: required(input.code),
            branchId: input.branchId ?? null,
            ...(input.isActive === undefined
              ? {}
              : { isActive: input.isActive }),
          },
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "DEPARTMENT_CREATED",
          "Department",
          record.id,
          null,
          record,
        );
        return record;
      });
    },
    update: async (
      id: string,
      input: MasterRecordInput,
      metadata: MasterRequestMetadata,
    ) => {
      if (input.branchId !== undefined) {
        await validateDepartmentBranch(input.branchId);
      }
      return prisma.$transaction(async (transaction) => {
        const before = await transaction.department.findUnique({
          where: { id },
        });
        if (!before) throw new NotFoundError("Department not found");
        const record = await transaction.department.update({
          where: { id },
          data: input,
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "DEPARTMENT_UPDATED",
          "Department",
          id,
          before,
          record,
        );
        return record;
      });
    },
    deactivate: async (id: string, metadata: MasterRequestMetadata) =>
      prisma.$transaction(async (transaction) => {
        const before = await transaction.department.findUnique({
          where: { id },
        });
        if (!before) throw new NotFoundError("Department not found");
        const record = await transaction.department.update({
          where: { id },
          data: { isActive: false },
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "DEPARTMENT_DEACTIVATED",
          "Department",
          id,
          before,
          record,
        );
        return record;
      }),
  },
  designations: {
    list: (query: MasterListQuery) => {
      const where = { ...textFilter(query), ...activeFilter(query) };
      return listPage(
        query,
        () =>
          prisma.designation.findMany({
            where,
            skip: (query.page - 1) * query.limit,
            take: query.limit,
            orderBy: [{ name: "asc" }, { id: "asc" }],
          }),
        () => prisma.designation.count({ where }),
      );
    },
    get: async (id: string) => {
      const record = await prisma.designation.findUnique({ where: { id } });
      if (!record) throw new NotFoundError("Designation not found");
      return record;
    },
    create: (input: MasterRecordInput, metadata: MasterRequestMetadata) =>
      prisma.$transaction(async (transaction) => {
        const record = await transaction.designation.create({
          data: {
            name: required(input.name),
            code: required(input.code),
            ...(input.isActive === undefined
              ? {}
              : { isActive: input.isActive }),
          },
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "DESIGNATION_CREATED",
          "Designation",
          record.id,
          null,
          record,
        );
        return record;
      }),
    update: (
      id: string,
      input: MasterRecordInput,
      metadata: MasterRequestMetadata,
    ) =>
      prisma.$transaction(async (transaction) => {
        const before = await transaction.designation.findUnique({
          where: { id },
        });
        if (!before) throw new NotFoundError("Designation not found");
        const record = await transaction.designation.update({
          where: { id },
          data: input,
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "DESIGNATION_UPDATED",
          "Designation",
          id,
          before,
          record,
        );
        return record;
      }),
    deactivate: (id: string, metadata: MasterRequestMetadata) =>
      prisma.$transaction(async (transaction) => {
        const before = await transaction.designation.findUnique({
          where: { id },
        });
        if (!before) throw new NotFoundError("Designation not found");
        const record = await transaction.designation.update({
          where: { id },
          data: { isActive: false },
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "DESIGNATION_DEACTIVATED",
          "Designation",
          id,
          before,
          record,
        );
        return record;
      }),
  },
  jobGrades: {
    list: (query: MasterListQuery) => {
      const where = { ...textFilter(query), ...activeFilter(query) };
      return listPage(
        query,
        () =>
          prisma.jobGrade.findMany({
            where,
            skip: (query.page - 1) * query.limit,
            take: query.limit,
            orderBy: [{ name: "asc" }, { id: "asc" }],
          }),
        () => prisma.jobGrade.count({ where }),
      );
    },
    get: async (id: string) => {
      const record = await prisma.jobGrade.findUnique({ where: { id } });
      if (!record) throw new NotFoundError("Job grade not found");
      return record;
    },
    create: (input: MasterRecordInput, metadata: MasterRequestMetadata) =>
      prisma.$transaction(async (transaction) => {
        const record = await transaction.jobGrade.create({
          data: {
            name: required(input.name),
            code: required(input.code),
            ...(input.isActive === undefined
              ? {}
              : { isActive: input.isActive }),
          },
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "JOB_GRADE_CREATED",
          "JobGrade",
          record.id,
          null,
          record,
        );
        return record;
      }),
    update: (
      id: string,
      input: MasterRecordInput,
      metadata: MasterRequestMetadata,
    ) =>
      prisma.$transaction(async (transaction) => {
        const before = await transaction.jobGrade.findUnique({ where: { id } });
        if (!before) throw new NotFoundError("Job grade not found");
        const record = await transaction.jobGrade.update({
          where: { id },
          data: input,
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "JOB_GRADE_UPDATED",
          "JobGrade",
          id,
          before,
          record,
        );
        return record;
      }),
    deactivate: (id: string, metadata: MasterRequestMetadata) =>
      prisma.$transaction(async (transaction) => {
        const before = await transaction.jobGrade.findUnique({ where: { id } });
        if (!before) throw new NotFoundError("Job grade not found");
        const record = await transaction.jobGrade.update({
          where: { id },
          data: { isActive: false },
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "JOB_GRADE_DEACTIVATED",
          "JobGrade",
          id,
          before,
          record,
        );
        return record;
      }),
  },
  workLocations: {
    list: (query: MasterListQuery) => {
      const where = { ...textFilter(query), ...activeFilter(query) };
      return listPage(
        query,
        () =>
          prisma.workLocation.findMany({
            where,
            skip: (query.page - 1) * query.limit,
            take: query.limit,
            orderBy: [{ name: "asc" }, { id: "asc" }],
          }),
        () => prisma.workLocation.count({ where }),
      );
    },
    get: async (id: string) => {
      const record = await prisma.workLocation.findUnique({ where: { id } });
      if (!record) throw new NotFoundError("Work location not found");
      return record;
    },
    create: (input: MasterRecordInput, metadata: MasterRequestMetadata) =>
      prisma.$transaction(async (transaction) => {
        const record = await transaction.workLocation.create({
          data: {
            name: required(input.name),
            code: required(input.code),
            ...(input.isActive === undefined
              ? {}
              : { isActive: input.isActive }),
          },
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "WORK_LOCATION_CREATED",
          "WorkLocation",
          record.id,
          null,
          record,
        );
        return record;
      }),
    update: (
      id: string,
      input: MasterRecordInput,
      metadata: MasterRequestMetadata,
    ) =>
      prisma.$transaction(async (transaction) => {
        const before = await transaction.workLocation.findUnique({
          where: { id },
        });
        if (!before) throw new NotFoundError("Work location not found");
        const record = await transaction.workLocation.update({
          where: { id },
          data: input,
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "WORK_LOCATION_UPDATED",
          "WorkLocation",
          id,
          before,
          record,
        );
        return record;
      }),
    deactivate: (id: string, metadata: MasterRequestMetadata) =>
      prisma.$transaction(async (transaction) => {
        const before = await transaction.workLocation.findUnique({
          where: { id },
        });
        if (!before) throw new NotFoundError("Work location not found");
        const record = await transaction.workLocation.update({
          where: { id },
          data: { isActive: false },
        });
        await writeMasterAudit(
          transaction,
          metadata,
          "WORK_LOCATION_DEACTIVATED",
          "WorkLocation",
          id,
          before,
          record,
        );
        return record;
      }),
  },
};

export type MasterDataServices = typeof masterDataServices;
export type MasterDataResource = keyof MasterDataServices;
export type MasterDataListResponse = MasterListResult;

export type MasterRequestMetadata = {
  actorUserId: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
};

const writeMasterAudit = async (
  transaction: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  metadata: MasterRequestMetadata,
  action: string,
  entityType: string,
  entityId: string,
  before: object | null,
  after: object,
) =>
  writeAuditLog(transaction, {
    actorUserId: metadata.actorUserId,
    action,
    entityType,
    entityId,
    after,
    ...(before === null ? {} : { before }),
    ipAddress: metadata.ipAddress?.slice(0, 45),
    userAgent: metadata.userAgent?.slice(0, 512),
    requestId: metadata.requestId,
  });

const required = (value: string | undefined): string => {
  if (value === undefined)
    throw new Error("Required master data field missing");
  return value;
};

const validateDepartmentBranch = async (
  branchId: string | null | undefined,
) => {
  if (branchId === undefined || branchId === null) return;
  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
    select: { isActive: true },
  });
  if (!branch) throw new NotFoundError("Branch not found");
  if (!branch.isActive) {
    throw new ConflictError("Department branch must be active");
  }
};
