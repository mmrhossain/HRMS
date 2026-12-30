import { z } from "zod";

const organizationSettingsShape = {
  name: z.string().trim().min(1).max(150),
  legalName: z.string().trim().max(200).nullable(),
  timezone: z.string().trim().min(1).max(100),
  defaultCurrency: z.string().regex(/^[A-Z]{3}$/),
  weekendDays: z
    .array(z.number().int().min(0).max(6))
    .max(7)
    .refine((days) => new Set(days).size === days.length),
  fiscalYearStartMonth: z.number().int().min(1).max(12),
  logoKey: z.string().trim().min(1).max(512).nullable(),
};

export const updateOrganizationSettingsSchema = z
  .object(organizationSettingsShape)
  .partial()
  .strict()
  .refine((settings) => Object.keys(settings).length > 0, {
    message: "At least one organization setting must be provided",
  });

export type UpdateOrganizationSettingsInput = z.infer<
  typeof updateOrganizationSettingsSchema
>;
