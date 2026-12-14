import type { Batch } from "../components/jobs/types";
import { apiFetch } from "./api";
import { apiUrl } from "./api-base";

/**
 * Jobs data access. Backed by the Worker; no mock data.
 * Endpoints live in backend/src/routes/jobs.routes.ts and always scope to the
 * visitor identified by the session cookie.
 */
export const JOBS_ROUTES = {
  list: "/api/jobs",
  detail: (id: string) => "/api/jobs/" + id,
  retry: (id: string) => "/api/jobs/" + id + "/retry",
  zip: (id: string) => "/api/jobs/" + id + "/zip",
};

export async function listBatches(): Promise<Batch[]> {
  return apiFetch<Batch[]>(JOBS_ROUTES.list);
}

export async function getBatch(id: string): Promise<Batch> {
  return apiFetch<Batch>(JOBS_ROUTES.detail(id));
}

/** Returns the number of rows queued for retry. */
export async function retryFailed(id: string): Promise<number> {
  const result = await apiFetch<{ requeued: number }>(JOBS_ROUTES.retry(id), {
    method: "POST",
  });
  return result.requeued;
}

export function zipUrl(id: string): string {
  return apiUrl(JOBS_ROUTES.zip(id));
}