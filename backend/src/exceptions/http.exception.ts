import type { ContentfulStatusCode } from "hono/utils/http-status";

/** Error codes returned in the API envelope. Keep stable; the UI keys off them. */
export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "PAYLOAD_TOO_LARGE"
  | "UNPROCESSABLE_ENTITY"
  | "RATE_LIMITED"
  | "GONE"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR";

export class HttpException extends Error {
  public readonly status: ContentfulStatusCode;
  public readonly code: ErrorCode;
  public readonly details?: unknown;

  constructor(status: ContentfulStatusCode, code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "HttpException";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = "Bad request", details?: unknown): HttpException {
    return new HttpException(400, "BAD_REQUEST", message, details);
  }

  static unauthorized(message = "Sign in required"): HttpException {
    return new HttpException(401, "UNAUTHORIZED", message);
  }

  static forbidden(message = "You do not have access to this resource"): HttpException {
    return new HttpException(403, "FORBIDDEN", message);
  }

  static notFound(message = "Not found"): HttpException {
    return new HttpException(404, "NOT_FOUND", message);
  }

  static conflict(message = "Conflict"): HttpException {
    return new HttpException(409, "CONFLICT", message);
  }

  static payloadTooLarge(message = "Upload is too large"): HttpException {
    return new HttpException(413, "PAYLOAD_TOO_LARGE", message);
  }

  static unprocessable(message = "Unprocessable request", details?: unknown): HttpException {
    return new HttpException(422, "UNPROCESSABLE_ENTITY", message, details);
  }

  static gone(message = "This resource no longer exists"): HttpException {
    return new HttpException(410, "GONE", message);
  }

  static serviceUnavailable(message = "Service temporarily unavailable"): HttpException {
    return new HttpException(503, "SERVICE_UNAVAILABLE", message);
  }

  static internal(message = "Unexpected server error"): HttpException {
    return new HttpException(500, "INTERNAL_ERROR", message);
  }
}