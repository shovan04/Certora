import type { ErrorHandler } from "hono";
import { HttpException } from "../exceptions/http.exception";
import { ValidationException } from "../exceptions/validation.exception";
import type { AppEnv } from "../interfaces/env.interface";
import { fail } from "../utilities/response";

export const errorHandler: ErrorHandler<AppEnv> = (error, c) => {
  if (error instanceof ValidationException || error instanceof HttpException) {
    if (error.status >= 500) {
      console.error({ requestId: c.get("requestId"), code: error.code, message: error.message });
    }
    return fail(c, error.code, error.message, error.status, error.details);
  }

  console.error({
    requestId: c.get("requestId"),
    message: error instanceof Error ? error.message : "Unknown error",
    stack: error instanceof Error ? error.stack : undefined,
  });

  return fail(c, "INTERNAL_ERROR", "Unexpected server error", 500);
};
