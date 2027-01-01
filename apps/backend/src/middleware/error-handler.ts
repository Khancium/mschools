import type { ApiErrorBody } from "@mschools/types";
import type { FastifyError, FastifyInstance } from "fastify";
import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";
import type { ErrorReporter } from "../services/error-reporting.js";
import { AppError, notFound } from "../utils/errors.js";

const UNIQUE_VIOLATION = "23505";
const EXCLUSION_VIOLATION = "23P01";

/** Drizzle wraps PostgreSQL errors, so the code can be on the cause. */
function isDatabaseConflict(error: unknown): boolean {
  for (let current = error; current instanceof Error; current = current.cause) {
    const { code } = current as { code?: unknown };
    if (code === UNIQUE_VIOLATION || code === EXCLUSION_VIOLATION) return true;
  }
  return false;
}

function toAppError(error: FastifyError): AppError | undefined {
  if (error instanceof AppError) return error;
  if (hasZodFastifySchemaValidationErrors(error)) {
    return new AppError(
      400,
      "VALIDATION_ERROR",
      "The request is invalid",
      error.validation.map((issue) => ({
        location: error.validationContext,
        path: issue.instancePath,
        message: issue.message,
      })),
    );
  }
  if (isDatabaseConflict(error)) {
    return new AppError(409, "CONFLICT", "This conflicts with an existing record");
  }
  // Fastify's own client errors, such as malformed JSON or an oversized body.
  if (error.code?.startsWith("FST_") && error.statusCode && error.statusCode < 500) {
    return new AppError(error.statusCode, "BAD_REQUEST", error.message);
  }
  return undefined;
}

export function registerErrorHandling(app: FastifyInstance, reporter?: ErrorReporter) {
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    let known = toAppError(error);
    if (!known || known.statusCode >= 500) {
      request.log.error({ err: error }, "Request failed");
      reporter?.report(error, {
        requestId: request.id,
        method: request.method,
        route: request.routeOptions.url ?? "unknown",
      });
    }
    known ??= new AppError(500, "INTERNAL_ERROR", "Something went wrong");

    const { code, message, details } = known;
    const body: ApiErrorBody = {
      error: { code, message, ...(details === undefined ? {} : { details }) },
    };
    // Bypasses the route's response schema, which describes only successful responses.
    return reply
      .status(known.statusCode)
      .type("application/json; charset=utf-8")
      .serializer(JSON.stringify)
      .send(body);
  });

  app.setNotFoundHandler(() => {
    throw notFound("This endpoint does not exist");
  });
}
