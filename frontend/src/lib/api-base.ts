/**
 * Base URL for every API call. The frontend and API live on different hosts in
 * production (certora.shovan04.in vs api.certora.shovan04.in), so calls must be
 * absolute. Set PUBLIC_API_BASE_URL at build time; local dev defaults to the
 * wrangler dev port.
 */
const configured = (import.meta.env as Record<string, string | undefined>).PUBLIC_API_BASE_URL?.trim();

export const API_BASE = (configured && configured.length > 0 ? configured : "http://localhost:8787").replace(
  /\/+$/,
  "",
);

/** Joins the API base with an absolute API path. */
export function apiUrl(path: string): string {
  return API_BASE + (path.startsWith("/") ? path : "/" + path);
}
