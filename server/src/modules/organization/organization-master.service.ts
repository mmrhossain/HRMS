import { ConflictError, NotFoundError } from "../../common/errors/app-error.js";
import { paginationMeta } from "../../common/utils/pagination.js";
import { prisma } from "../../database/prisma.js";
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
    create: (input: MasterRecordInput) =>
      prisma.branch.create({
        data: {
          name: required(input.name),
          code: required(input.code),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
        },
      }),
    update: async (id: string, input: MasterRecordInput) => {
      await masterDataServices.branches.get(id);
      return prisma.branch.update({ where: { id }, data: input });
    },
    deactivate: async (id: string) => {
      await masterDataServices.branches.get(id);
      return prisma.branch.update({ where: { id }, data: { isActive: false } });
    },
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
    create: async (input: MasterRecordInput) => {
      await validateDepartmentBranch(input.branchId);
      return prisma.department.create({
        data: {
          name: required(input.name),
          code: required(input.code),
          branchId: input.branchId ?? null,
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
        },
      });
    },
    update: async (id: string, input: MasterRecordInput) => {
      await masterDataServices.departments.get(id);
      if (input.branchId !== undefined) {
        await validateDepartmentBranch(input.branchId);
      }
      return prisma.department.update({ where: { id }, data: input });
    },
    deactivate: async (id: string) => {
      await masterDataServices.departments.get(id);
      return prisma.department.update({
        where: { id },
        data: { isActive: false },
      });
    },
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
    create: (input: MasterRecordInput) =>
      prisma.designation.create({
        data: {
          name: required(input.name),
          code: required(input.code),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
        },
      }),
    update: async (id: string, input: MasterRecordInput) => {
      await masterDataServices.designations.get(id);
      return prisma.designation.update({ where: { id }, data: input });
    },
    deactivate: async (id: string) => {
      await masterDataServices.designations.get(id);
      return prisma.designation.update({
        where: { id },
        data: { isActive: false },
      });
    },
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
    create: (input: MasterRecordInput) =>
      prisma.jobGrade.create({
        data: {
          name: required(input.name),
          code: required(input.code),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
        },
      }),
    update: async (id: string, input: MasterRecordInput) => {
      await masterDataServices.jobGrades.get(id);
      return prisma.jobGrade.update({ where: { id }, data: input });
    },
    deactivate: async (id: string) => {
      await masterDataServices.jobGrades.get(id);
      return prisma.jobGrade.update({
        where: { id },
        data: { isActive: false },
      });
    },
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
    create: (input: MasterRecordInput) =>
      prisma.workLocation.create({
        data: {
          name: required(input.name),
          code: required(input.code),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
        },
      }),
    update: async (id: string, input: MasterRecordInput) => {
      await masterDataServices.workLocations.get(id);
      return prisma.workLocation.update({ where: { id }, data: input });
    },
    deactivate: async (id: string) => {
      await masterDataServices.workLocations.get(id);
      return prisma.workLocation.update({
        where: { id },
        data: { isActive: false },
      });
    },
  },
};

export type MasterDataServices = typeof masterDataServices;
export type MasterDataResource = keyof MasterDataServices;
export type MasterDataListResponse = MasterListResult;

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
