import type { Batch } from "../components/jobs/mock";
import { findMockBatch, listMockBatches, retryMockBatch } from "../components/jobs/mock";
import { apiFetch } from "./api";

/**
 * Jobs data access.
 *
 * TRD has no route for listing batches. Proposed: GET /api/jobs. Until it is
 * approved the page keeps mock data (JOBS_API_MOCK). Detail, retry and ZIP
 * paths already follow TRD §6 so flipping the flag wires the real API.
 */
export const JOBS_API_MOCK = true;

export const JOBS_ROUTES = {
  list: "/api/jobs",
  detail: (id: string) => "/api/jobs/" + id,
  retry: (id: string) => "/api/jobs/" + id + "/retry",
  zip: (id: string) => "/api/jobs/" + id + "/zip",
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function listBatches(): Promise<Batch[]> {
  if (JOBS_API_MOCK) {
    await delay(240);
    return listMockBatches();
  }
  return apiFetch<Batch[]>(JOBS_ROUTES.list);
}

export async function getBatch(id: string): Promise<Batch> {
  if (JOBS_API_MOCK) {
    const batch = findMockBatch(id);
    if (!batch) throw new Error("Batch not found");
    return batch;
  }
  return apiFetch<Batch>(JOBS_ROUTES.detail(id));
}

/** Returns the number of rows queued for retry. */
export async function retryFailed(id: string): Promise<number> {
  if (JOBS_API_MOCK) return retryMockBatch(id);
  const result = await apiFetch<{ requeued: number }>(JOBS_ROUTES.retry(id), {
    method: "POST",
  });
  return result.requeued;
}

export function zipUrl(id: string): string {
  return JOBS_ROUTES.zip(id);
}
