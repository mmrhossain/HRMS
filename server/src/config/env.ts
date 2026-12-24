import "dotenv/config";
import { z } from "zod";

const optionalValue = <Schema extends z.ZodType>(schema: Schema) =>
  z.preprocess(
    (value) => (value === "" ? undefined : value),
    schema.optional(),
  );

const booleanFromString = z
  .enum(["true", "false"])
  .transform((value) => value === "true");
const postgresUrl = z.url({ protocol: /^postgres(?:ql)?$/ });

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().positive().default(5000),
    DATABASE_URL: optionalValue(postgresUrl),
    DATABASE_URL_TEST: optionalValue(postgresUrl),
    ACCESS_TOKEN_SECRET: z.string().min(32),
    REFRESH_TOKEN_SECRET: z.string().min(32),
    ACCESS_TOKEN_EXPIRES_IN: z
      .string()
      .regex(/^[1-9]\d*[smhd]$/, "Use an integer followed by s, m, h, or d")
      .default("15m"),
    REFRESH_TOKEN_EXPIRES_IN: z
      .string()
      .regex(/^[1-9]\d*[smhd]$/, "Use an integer followed by s, m, h, or d")
      .default("7d"),
    CLIENT_URL: z.url().default("http://localhost:3000"),
    COOKIE_DOMAIN: z.string().optional().default(""),
    COOKIE_SECURE: booleanFromString.default(false),
    COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
    TRUST_PROXY: booleanFromString.default(false),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    SEED_ADMIN_EMAIL: optionalValue(z.email()),
    SEED_ADMIN_PASSWORD: optionalValue(
      z
        .string()
        .min(12)
        .refine(
          (password) => Buffer.byteLength(password, "utf8") <= 72,
          "must not exceed 72 UTF-8 bytes when using bcrypt",
        ),
    ),
    SEED_ORGANIZATION_NAME: optionalValue(z.string().trim().min(1)),
    SEED_ORGANIZATION_FISCAL_YEAR_START_MONTH: optionalValue(
      z.coerce.number().int().min(1).max(12),
    ),
  })
  .superRefine((config, context) => {
    if (config.NODE_ENV === "test" && !config.DATABASE_URL_TEST) {
      context.addIssue({
        code: "custom",
        path: ["DATABASE_URL_TEST"],
        message: "is required when NODE_ENV is test",
      });
    }

    if (config.NODE_ENV !== "test" && !config.DATABASE_URL) {
      context.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message: "is required outside test mode",
      });
    }

    if (
      config.DATABASE_URL &&
      config.DATABASE_URL_TEST &&
      refersToSameDatabase(config.DATABASE_URL, config.DATABASE_URL_TEST)
    ) {
      context.addIssue({
        code: "custom",
        path: ["DATABASE_URL_TEST"],
        message: "must point to a different database than DATABASE_URL",
      });
    }

    if (config.COOKIE_SAME_SITE === "none" && !config.COOKIE_SECURE) {
      context.addIssue({
        code: "custom",
        path: ["COOKIE_SECURE"],
        message: "must be true when COOKIE_SAME_SITE is none",
      });
    }

    const hasSeedEmail = config.SEED_ADMIN_EMAIL !== undefined;
    const hasSeedPassword = config.SEED_ADMIN_PASSWORD !== undefined;
    if (hasSeedEmail !== hasSeedPassword) {
      context.addIssue({
        code: "custom",
        path: [hasSeedEmail ? "SEED_ADMIN_PASSWORD" : "SEED_ADMIN_EMAIL"],
        message: "must be set together with the other seed admin variable",
      });
    }

    const hasOrganizationName = config.SEED_ORGANIZATION_NAME !== undefined;
    const hasFiscalYearStartMonth =
      config.SEED_ORGANIZATION_FISCAL_YEAR_START_MONTH !== undefined;
    if (hasOrganizationName !== hasFiscalYearStartMonth) {
      context.addIssue({
        code: "custom",
        path: [
          hasOrganizationName
            ? "SEED_ORGANIZATION_FISCAL_YEAR_START_MONTH"
            : "SEED_ORGANIZATION_NAME",
        ],
        message:
          "must be set together with the other organization seed variable",
      });
    }

    if (config.NODE_ENV === "production" && !config.COOKIE_SECURE) {
      context.addIssue({
        code: "custom",
        path: ["COOKIE_SECURE"],
        message: "must be true in production",
      });
    }
  });

const refersToSameDatabase = (first: string, second: string): boolean => {
  const firstUrl = new URL(first);
  const secondUrl = new URL(second);

  return (
    firstUrl.hostname.toLowerCase() === secondUrl.hostname.toLowerCase() &&
    (firstUrl.port || "5432") === (secondUrl.port || "5432") &&
    firstUrl.pathname === secondUrl.pathname
  );
};

export const parseEnvironment = (source: NodeJS.ProcessEnv = process.env) => {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map(
        (issue) => `${issue.path.join(".") || "environment"}: ${issue.message}`,
      )
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const DATABASE_URL =
    result.data.NODE_ENV === "test"
      ? result.data.DATABASE_URL_TEST
      : result.data.DATABASE_URL;

  if (!DATABASE_URL) {
    throw new Error(
      "Invalid environment configuration: DATABASE_URL is required",
    );
  }

  return { ...result.data, DATABASE_URL };
};

export const env = parseEnvironment();
