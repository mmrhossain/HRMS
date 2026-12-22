import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { AppError, ValidationError } from "../errors/app-error.js";

export const notFoundMiddleware: RequestHandler = (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.path} not found`,
    error: {
      code: "NOT_FOUND",
    },
  });
};

export const errorMiddleware: ErrorRequestHandler = (error, req, res, next) => {
  void next;

  if (isBodyParserError(error)) {
    const statusCode = error.status;
    const message =
      statusCode === 413
        ? "Request body is too large"
        : "Invalid JSON request body";
    res.status(statusCode).json({
      success: false,
      message,
      error: {
        code: statusCode === 413 ? "PAYLOAD_TOO_LARGE" : "INVALID_JSON",
      },
    });
    return;
  }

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
    const mappedError = mapPrismaError(error);
    res.status(mappedError.statusCode).json({
      success: false,
      message: mappedError.message,
      error: { code: mappedError.code },
    });
    return;
  }

  if (isPostgresError(error)) {
    const mappedError = mapPostgresError(error);
    if (mappedError) {
      res.status(mappedError.statusCode).json({
        success: false,
        message: mappedError.message,
        error: { code: mappedError.code },
      });
      return;
    }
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
    {
      errorName: error instanceof Error ? error.name : "UnknownError",
      requestId: req.id,
      ...(isPrismaKnownError(error) || isPostgresError(error)
        ? { databaseCode: error.code }
        : {}),
    },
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

type PrismaKnownError = { code: string; meta?: unknown };
type PostgresError = { code: string; constraint?: string };
type MappedError = { statusCode: number; code: string; message: string };

const isBodyParserError = (
  error: unknown,
): error is { status: 400 | 413; type: string } =>
  typeof error === "object" &&
  error !== null &&
  "status" in error &&
  (error.status === 400 || error.status === 413) &&
  "type" in error &&
  (error.type === "entity.parse.failed" || error.type === "entity.too.large");

const isPrismaKnownError = (error: unknown): error is PrismaKnownError =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  typeof error.code === "string" &&
  /^P\d{4}$/.test(error.code);

const isPostgresError = (error: unknown): error is PostgresError =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  typeof error.code === "string" &&
  /^[0-9A-Z]{5}$/.test(error.code);

const mapPrismaError = (error: PrismaKnownError): MappedError => {
  const constraint = getConstraintName(error.meta);
  if (constraint === "EmploymentAssignment_noOverlappingDates_excl") {
    return {
      statusCode: 409,
      code: "CONFLICT",
      message: "Employment assignments cannot overlap for an employee",
    };
  }

  switch (error.code) {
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
    case "P2004":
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

const mapPostgresError = (error: PostgresError): MappedError | undefined => {
  if (
    error.code === "23P01" &&
    error.constraint === "EmploymentAssignment_noOverlappingDates_excl"
  ) {
    return {
      statusCode: 409,
      code: "CONFLICT",
      message: "Employment assignments cannot overlap for an employee",
    };
  }

  switch (error.code) {
    case "23505":
      return {
        statusCode: 409,
        code: "CONFLICT",
        message: "A record with these details already exists",
      };
    case "23503":
      return {
        statusCode: 409,
        code: "CONFLICT",
        message: "The operation conflicts with related records",
      };
    case "23514":
      return {
        statusCode: 400,
        code: "VALIDATION_ERROR",
        message: "The submitted data violates a validation rule",
      };
    default:
      return undefined;
  }
};

const getConstraintName = (meta: unknown): string | undefined => {
  if (typeof meta !== "object" || meta === null || !("constraint" in meta)) {
    return undefined;
  }
  return typeof meta.constraint === "string" ? meta.constraint : undefined;
};
