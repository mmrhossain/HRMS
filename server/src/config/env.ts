import "dotenv/config";
import { z } from "zod";

const booleanFromString = z
  .enum(["true", "false"])
  .transform((value) => value === "true");

const isTest = process.env.NODE_ENV === "test" || process.env.VITEST === "true";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  DATABASE_URL: isTest
    ? z.string().default("postgresql://hrms:hrms@localhost:5432/hrms_test")
    : z.string().url(),
  ACCESS_TOKEN_SECRET: z
    .string()
    .min(32)
    .default(isTest ? "test-access-secret-that-is-at-least-32-chars" : ""),
  REFRESH_TOKEN_SECRET: z
    .string()
    .min(32)
    .default(isTest ? "test-refresh-secret-that-is-at-least-32-chars" : ""),
  ACCESS_TOKEN_EXPIRES_IN: z.string().default("15m"),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default("7d"),
  CLIENT_URL: z.string().url().default("http://localhost:3000"),
  COOKIE_DOMAIN: z.string().optional().default(""),
  COOKIE_SECURE: booleanFromString.default(false),
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
});

export const env = envSchema.parse(process.env);
