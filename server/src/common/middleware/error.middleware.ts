import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { AppError, ValidationError } from "../errors/app-error.js";

export const notFoundMiddleware: RequestHandler = (req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  });
};

export const errorMiddleware: ErrorRequestHandler = (error, req, res, next) => {
  void next;

  if (error instanceof ZodError) {
    const validationError = new ValidationError(
      "Validation failed",
      error.flatten(),
    );
    res.status(validationError.statusCode).json({
      success: false,
      error: {
        code: validationError.code,
        message: validationError.message,
        ...(env.NODE_ENV === "development"
          ? { details: validationError.details }
          : {}),
      },
    });
    return;
  }

  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error instanceof ValidationError &&
        env.NODE_ENV === "development" &&
        error.details
          ? { details: error.details }
          : {}),
      },
    });
    return;
  }

  logger.error(
    { err: error, requestId: req.headers["x-request-id"] },
    "Unhandled application error",
  );
  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message:
        env.NODE_ENV === "production"
          ? "An unexpected error occurred"
          : String(error),
    },
  });
};
