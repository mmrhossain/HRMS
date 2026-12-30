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

export const assignmentHistoryParamsSchema = z
  .object({ id: z.uuid() })
  .strict();
export const assignmentHistoryQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const transferAssignmentSchema = z
  .object({
    effectiveDate: dateOnlySchema,
    type: z.enum(["TRANSFERRED", "PROMOTED"]),
    notes: z.string().trim().max(2000).nullable().optional(),
    reason: z.string().trim().max(1000).nullable().optional(),
    assignment: z
      .object(assignmentFields)
      .strict()
      .refine((assignment) => Object.keys(assignment).length > 0, {
        message: "At least one assignment field must be provided",
      }),
  })
  .strict();

export type TransferAssignmentInput = z.output<typeof transferAssignmentSchema>;
