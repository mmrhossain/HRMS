import type { RequestHandler } from "express";
import { asyncHandler } from "../../common/utils/async-handler.js";
import { logger } from "../../config/logger.js";
import { checkDatabase } from "../../database/prisma.js";

export const getHealth: RequestHandler = asyncHandler(async (_req, res) => {
  try {
    await checkDatabase();
    res.status(200).json({
      success: true,
      data: {
        status: "healthy",
        database: "connected",
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    logger.warn(
      { errorName: error instanceof Error ? error.name : "UnknownError" },
      "Database health check failed",
    );
    res.status(503).json({
      success: false,
      message: "Service temporarily unavailable",
      error: { code: "DATABASE_UNAVAILABLE" },
    });
  }
});
