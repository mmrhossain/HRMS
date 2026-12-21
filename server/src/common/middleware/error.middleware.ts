import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { AppError, ValidationError } from "../errors/app-error.js";

export const notFoundMiddleware: RequestHandler = (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
    error: {
      code: "NOT_FOUND",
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
      message: validationError.message,
      error: {
        code: validationError.code,
        ...(env.NODE_ENV === "development"
          ? { details: validationError.details }
          : {}),
      },
    });
    return;
  }

  if (isPrismaKnownError(error)) {
    const mappedError = mapPrismaError(error.code);
    res.status(mappedError.statusCode).json({
      success: false,
      message: mappedError.message,
      error: { code: mappedError.code },
    });
    return;
  }

  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
      error: {
        code: error.code,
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
    },
    message: "An unexpected error occurred",
  });
};

type PrismaKnownError = { code: string };

const isPrismaKnownError = (error: unknown): error is PrismaKnownError =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  typeof error.code === "string" &&
  /^P\d{4}$/.test(error.code);

const mapPrismaError = (code: string) => {
  switch (code) {
    case "P2002":
      return {
        statusCode: 409,
        code: "CONFLICT",
        message: "A record with these details already exists",
      };
    case "P2025":
      return {
        statusCode: 404,
        code: "NOT_FOUND",
        message: "The requested record was not found",
      };
    case "P2003":
    case "P2014":
      return {
        statusCode: 409,
        code: "CONFLICT",
        message: "The operation conflicts with related records",
      };
    default:
      return {
        statusCode: 500,
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred",
      };
  }
};
