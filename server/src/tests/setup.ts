process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://hrms:hrms@localhost:5432/hrms_test";
process.env.ACCESS_TOKEN_SECRET =
  "test-access-secret-that-is-at-least-32-characters";
process.env.REFRESH_TOKEN_SECRET =
  "test-refresh-secret-that-is-at-least-32-characters";
