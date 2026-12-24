import request from "supertest";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";
import { app } from "../app.js";
import * as database from "../database/prisma.js";

describe("health endpoint", () => {
  let databaseCheck: MockInstance<typeof database.checkDatabase>;

  beforeEach(() => {
    databaseCheck = vi.spyOn(database, "checkDatabase").mockResolvedValue();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns a healthy response", async () => {
    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe("healthy");
    expect(response.body.data.database).toBe("connected");
    expect(databaseCheck).toHaveBeenCalledOnce();
    expect(response.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("returns service unavailable when the database check fails", async () => {
    databaseCheck.mockRejectedValue(new Error("private database details"));

    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      success: false,
      message: "Service temporarily unavailable",
      error: { code: "DATABASE_UNAVAILABLE" },
    });
    expect(JSON.stringify(response.body)).not.toContain(
      "private database details",
    );
  });

  it("preserves a valid request ID and rejects unsafe values", async () => {
    const accepted = await request(app)
      .get("/api/v1/health")
      .set("x-request-id", "client-request:123");
    expect(accepted.headers["x-request-id"]).toBe("client-request:123");

    const rejected = await request(app)
      .get("/api/v1/health")
      .set("x-request-id", "unsafe@header");
    expect(rejected.headers["x-request-id"]).not.toBe("unsafe@header");
    expect(rejected.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("returns a safe JSON error for malformed request bodies", async () => {
    const response = await request(app)
      .post("/api/v1/health")
      .set("content-type", "application/json")
      .send("{");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_JSON");
    expect(response.body.message).toBe("Invalid JSON request body");
  });

  it("does not include query string values in not found responses", async () => {
    const response = await request(app).get("/missing?access_token=secret");

    expect(response.status).toBe(404);
    expect(response.body.message).toBe("Route GET /missing not found");
    expect(JSON.stringify(response.body)).not.toContain("secret");
  });
});
