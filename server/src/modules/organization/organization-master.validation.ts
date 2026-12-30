import { z } from "zod";

const nameSchema = z.string().trim().min(1).max(150);
const codeSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/)
  .transform((code) => code.toUpperCase());

const commonCreateShape = {
  name: nameSchema,
  code: codeSchema,
  isActive: z.boolean().optional(),
};

const commonUpdateSchema = z
  .object({
    ...commonCreateShape,
    isActive: z.boolean().optional(),
  })
  .partial()
  .strict()
  .refine((record) => Object.keys(record).length > 0, {
    message: "At least one field must be provided",
  });

const masterListQueryShape = {
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(100).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
};

export const masterListQuerySchema = z.object(masterListQueryShape).strict();
export const departmentListQuerySchema = z
  .object({ ...masterListQueryShape, branchId: z.uuid().optional() })
  .strict();

export const branchCreateSchema = z.object(commonCreateShape).strict();
export const branchUpdateSchema = commonUpdateSchema;

export const departmentCreateSchema = z
  .object({
    ...commonCreateShape,
    branchId: z.uuid().nullable().optional(),
  })
  .strict();
export const departmentUpdateSchema = z
  .object({
    ...commonCreateShape,
    branchId: z.uuid().nullable().optional(),
  })
  .partial()
  .strict()
  .refine((record) => Object.keys(record).length > 0, {
    message: "At least one field must be provided",
  });

export const designationCreateSchema = z.object(commonCreateShape).strict();
export const designationUpdateSchema = commonUpdateSchema;
export const jobGradeCreateSchema = z.object(commonCreateShape).strict();
export const jobGradeUpdateSchema = commonUpdateSchema;
export const workLocationCreateSchema = z.object(commonCreateShape).strict();
export const workLocationUpdateSchema = commonUpdateSchema;

export const masterRecordParamsSchema = z.object({ id: z.uuid() }).strict();

export type MasterListQuery = z.infer<typeof departmentListQuerySchema>;
export type MasterRecordInput = {
  name?: string;
  code?: string;
  isActive?: boolean;
  branchId?: string | null;
};
