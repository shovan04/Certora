import type { ErrorHandler } from "hono";
import { ZodError } from "zod";
import { HTTPException } from "hono/http-exception";
import { HttpException } from "../exceptions/http.exception";
import { ValidationException } from "../exceptions/validation.exception";
import type { AppEnv } from "../interfaces/env.interface";
import { fail } from "../utilities/response";

const CODE_BY_STATUS: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  413: "PAYLOAD_TOO_LARGE",
  410: "GONE",
  422: "UNPROCESSABLE_ENTITY",
  429: "RATE_LIMITED",
  503: "SERVICE_UNAVAILABLE",
};

export const errorHandler: ErrorHandler<AppEnv> = (error, c) => {
  if (error instanceof ValidationException || error instanceof HttpException) {
    if (error.status >= 500) {
      console.error({ requestId: c.get("requestId"), code: error.code, message: error.message });
    }
    return fail(c, error.code, error.message, error.status, error.details);
  }

  // Any schema parsed with .parse() (rather than safeParse) must still be a 422.
  if (error instanceof ZodError) {
    return fail(c, "UNPROCESSABLE_ENTITY", "Invalid input", 422, {
      issues: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  // Hono's own HTTPExceptions (CSRF rejection, body limits, …) carry a Response.
  // Surface them as JSON with their real status instead of a generic 500.
  if (error instanceof HTTPException) {
    if (error.status < 500 && error.status !== 401) {
      return fail(
        c,
        CODE_BY_STATUS[error.status] ?? "BAD_REQUEST",
        error.message || "Request rejected",
        error.status,
      );
    }
    return error.getResponse();
  }

  console.error({
    requestId: c.get("requestId"),
    message: error instanceof Error ? error.message : "Unknown error",
    stack: error instanceof Error ? error.stack : undefined,
  });

  return fail(c, "INTERNAL_ERROR", "Unexpected server error", 500);
};