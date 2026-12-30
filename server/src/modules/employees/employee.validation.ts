import { z } from "zod";

const dateOnlySchema = z.iso
  .date()
  .transform((date) => new Date(`${date}T00:00:00.000Z`));
const nullableText = (max: number) =>
  z.string().trim().max(max).nullable().optional();
const emailSchema = z.email().transform((email) => email.toLowerCase());

const employeeProfileFields = {
  firstName: z.string().trim().min(1).max(100),
  middleName: nullableText(100),
  lastName: z.string().trim().min(1).max(100),
  personalEmail: emailSchema.nullable().optional(),
  workEmail: emailSchema.nullable().optional(),
  phone: nullableText(40),
  dateOfBirth: dateOnlySchema.nullable().optional(),
};

export const createEmployeeSchema = z
  .object({
    employmentType: z
      .enum(["PERMANENT", "CONTRACT", "INTERN", "PART_TIME", "CONSULTANT"])
      .default("PERMANENT"),
    hireDate: dateOnlySchema,
    probationEndDate: dateOnlySchema.nullable().optional(),
    confirmationDate: dateOnlySchema.nullable().optional(),
    profile: z.object(employeeProfileFields).strict(),
    assignment: z
      .object({
        branchId: z.uuid().nullable().optional(),
        departmentId: z.uuid().nullable().optional(),
        designationId: z.uuid().nullable().optional(),
        jobGradeId: z.uuid().nullable().optional(),
        workLocationId: z.uuid().nullable().optional(),
        managerId: z.uuid().nullable().optional(),
      })
      .strict()
      .default({}),
  })
  .strict()
  .superRefine((employee, context) => {
    if (
      employee.probationEndDate &&
      employee.probationEndDate < employee.hireDate
    ) {
      context.addIssue({
        code: "custom",
        path: ["probationEndDate"],
        message: "Probation end date cannot be before hire date",
      });
    }
    if (
      employee.confirmationDate &&
      employee.confirmationDate < employee.hireDate
    ) {
      context.addIssue({
        code: "custom",
        path: ["confirmationDate"],
        message: "Confirmation date cannot be before hire date",
      });
    }
    if (
      employee.profile.dateOfBirth &&
      employee.profile.dateOfBirth > new Date()
    ) {
      context.addIssue({
        code: "custom",
        path: ["profile", "dateOfBirth"],
        message: "Date of birth cannot be in the future",
      });
    }
  });

export const updateEmployeeProfileSchema = z
  .object(employeeProfileFields)
  .partial()
  .strict()
  .refine((profile) => Object.keys(profile).length > 0, {
    message: "At least one profile field must be provided",
  });

export const employeeIdParamsSchema = z.object({ id: z.uuid() }).strict();

export type CreateEmployeeInput = z.output<typeof createEmployeeSchema>;
export type UpdateEmployeeProfileInput = z.output<
  typeof updateEmployeeProfileSchema
>;
