interface SuccessEnvelope<T> {
  success: true;
  data: T;
  requestId: string;
}

interface FailureEnvelope {
  success: false;
  error: { code: string; message: string; details?: unknown };
  requestId: string;
}

type Envelope<T> = SuccessEnvelope<T> | FailureEnvelope;

import { apiUrl } from "./api-base";

export class ApiError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

/**
 * Calls the API and unwraps the `{ success, data }` envelope.
 * Throws {@link ApiError} for both transport and API-level failures.
 */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  const hasBody = init?.body !== undefined && init.body !== null;
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  if (hasBody && !isFormData && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  const response = await fetch(apiUrl(path), {
    ...init,
    headers,
    // The visitor cookie lives on the API host; always include it.
    credentials: "include",
  });
  const body = (await response.json().catch(() => null)) as Envelope<T> | null;

  if (!body) {
    throw new ApiError("INVALID_RESPONSE", "The API returned an unreadable response", response.status);
  }

  if (!body.success) {
    throw new ApiError(body.error.code, body.error.message, response.status);
  }

  return body.data;
}