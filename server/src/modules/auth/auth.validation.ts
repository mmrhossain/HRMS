import { z } from "zod";

export const loginSchema = z.object({
  email: z.email().transform((email) => email.toLowerCase()),
  password: z
    .string()
    .min(1)
    .refine(
      (password) => Buffer.byteLength(password, "utf8") <= 72,
      "Password must not exceed 72 UTF-8 bytes",
    ),
});

export type LoginInput = z.infer<typeof loginSchema>;
