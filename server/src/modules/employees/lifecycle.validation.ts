import { z } from "zod";

const dateOnlySchema = z.iso
  .date()
  .transform((date) => new Date(`${date}T00:00:00.000Z`));

const assignmentFields = {
  branchId: z.uuid().nullable().optional(),
  departmentId: z.uuid().nullable().optional(),
  designationId: z.uuid().nullable().optional(),
  jobGradeId: z.uuid().nullable().optional(),
  workLocationId: z.uuid().nullable().optional(),
  managerId: z.uuid().nullable().optional(),
};

export const lifecycleHistoryQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const separateEmployeeSchema = z
  .object({
    separationType: z.enum([
      "RESIGNED",
      "TERMINATED",
      "RETIRED",
      "CONTRACT_END",
      "DEATH",
    ]),
    separationReason: z.string().trim().min(1).max(2000),
    lastWorkingDate: dateOnlySchema,
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const rehireEmployeeSchema = z
  .object({
    effectiveDate: dateOnlySchema,
    employmentStatus: z.enum(["ONBOARDING", "ACTIVE"]).default("ONBOARDING"),
    employmentType: z
      .enum(["PERMANENT", "CONTRACT", "INTERN", "PART_TIME", "CONSULTANT"])
      .optional(),
    assignment: z.object(assignmentFields).strict().default({}),
    reason: z.string().trim().max(1000).nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export type SeparateEmployeeInput = z.output<typeof separateEmployeeSchema>;
export type RehireEmployeeInput = z.output<typeof rehireEmployeeSchema>;
