import { describe, expect, it } from "vitest";
import { parseEnvironment } from "../config/env.js";

const validTestEnvironment: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  DATABASE_URL_TEST: "postgresql://hrms:hrms@localhost:5432/hrms_test",
  ACCESS_TOKEN_SECRET: "a".repeat(32),
  REFRESH_TOKEN_SECRET: "b".repeat(32),
};

describe("environment validation", () => {
  it("uses the isolated database URL in test mode", () => {
    expect(parseEnvironment(validTestEnvironment).DATABASE_URL).toBe(
      validTestEnvironment.DATABASE_URL_TEST,
    );
  });

  it("rejects a test URL that points to the main database", () => {
    expect(() =>
      parseEnvironment({
        ...validTestEnvironment,
        DATABASE_URL:
          "postgresql://another-user:another-password@LOCALHOST:5432/hrms_test?sslmode=require",
      }),
    ).toThrow("must point to a different database than DATABASE_URL");
  });

  it("reports missing or short secrets without printing their values", () => {
    expect(() =>
      parseEnvironment({
        ...validTestEnvironment,
        ACCESS_TOKEN_SECRET: "short",
      }),
    ).toThrow("ACCESS_TOKEN_SECRET");
  });

  it("requires secure cookies for production", () => {
    expect(() =>
      parseEnvironment({
        ...validTestEnvironment,
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://hrms:hrms@localhost:5432/hrms",
      }),
    ).toThrow("COOKIE_SECURE");
  });

  it("rejects bcrypt seed passwords over 72 UTF-8 bytes", () => {
    expect(() =>
      parseEnvironment({
        ...validTestEnvironment,
        SEED_ADMIN_EMAIL: "admin@example.com",
        SEED_ADMIN_PASSWORD: "a".repeat(73),
      }),
    ).toThrow("72 UTF-8 bytes");
  });

  it("requires both organization seed values together", () => {
    expect(() =>
      parseEnvironment({
        ...validTestEnvironment,
        SEED_ORGANIZATION_NAME: "Example Organization",
      }),
    ).toThrow("must be set together");
  });
});
