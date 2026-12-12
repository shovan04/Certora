import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppEnv } from "../interfaces/env.interface";

export interface ApiSuccess<T> {
  success: true;
  data: T;
  requestId: string;
}

export interface ApiFailure {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId: string;
}

export function ok<T>(c: Context<AppEnv>, data: T, status: ContentfulStatusCode = 200) {
  const body: ApiSuccess<T> = { success: true, data, requestId: c.get("requestId") };
  return c.json(body, status);
}

export function fail(
  c: Context<AppEnv>,
  code: string,
  message: string,
  status: ContentfulStatusCode = 400,
  details?: unknown,
) {
  const error: ApiFailure["error"] = { code, message };
  if (details !== undefined) error.details = details;
  const body: ApiFailure = { success: false, error, requestId: c.get("requestId") };
  return c.json(body, status);
}
