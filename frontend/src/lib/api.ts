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
  if (!headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  const response = await fetch(path, { ...init, headers });
  const body = (await response.json().catch(() => null)) as Envelope<T> | null;

  if (!body) {
    throw new ApiError("INVALID_RESPONSE", "The API returned an unreadable response", response.status);
  }

  if (!body.success) {
    throw new ApiError(body.error.code, body.error.message, response.status);
  }

  return body.data;
}
