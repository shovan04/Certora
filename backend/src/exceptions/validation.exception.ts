import type { ZodError } from "zod";
import { HttpException } from "./http.exception";

/** 422 for structural input problems, with a field-level summary. */
export class ValidationException extends HttpException {
  constructor(error: ZodError) {
    super(422, "VALIDATION_ERROR", "Request validation failed", {
      issues: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
    this.name = "ValidationException";
  }
}
