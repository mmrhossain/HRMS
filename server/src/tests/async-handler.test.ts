import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { errorMiddleware } from "../common/middleware/error.middleware.js";
import { ConflictError } from "../common/errors/app-error.js";
import { asyncHandler } from "../common/utils/async-handler.js";

describe("asyncHandler", () => {
  it("forwards rejected controller promises to centralized error handling", async () => {
    const app = express();
    app.get(
      "/failure",
      asyncHandler(async () => {
        throw new ConflictError("The operation conflicts with existing data");
      }),
    );
    app.use(errorMiddleware);

    const response = await request(app).get("/failure");

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      message: "The operation conflicts with existing data",
      error: { code: "CONFLICT" },
    });
  });
});
