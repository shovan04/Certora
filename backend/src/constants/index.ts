/** HTTP surface */
export const API_PREFIX = "/api";
export const APP_VERSION = "0.1.0";

/** Upstash Redis queue keys (TRD §7). */
export const QUEUE_KEYS = {
  pending: "q:pending",
  processing: "q:processing",
  dead: "q:dead",
} as const;

/** Queue tuning. Leases must exceed the longest single-certificate render. */
export const QUEUE = {
  batchSize: 10,
  leaseSeconds: 120,
  maxAttempts: 3,
  runTimeBudgetMs: 50_000,
} as const;

/** Product limits (PRD §7). */
/**
 * Largest batch a production Worker may render inline when the queue is
 * unavailable. Bigger batches are rejected with 503 before any rows exist.
 * Local development ignores this and keeps the full inline fallback.
 */
export const PROD_SAFE_INLINE_ROWS = 25;

export const LIMITS = {
  maxRowsPerBatch: 2_000,
  maxTemplateBytes: 2 * 1024 * 1024,
  retentionDays: 30,
  maxDesignElements: 200,
} as const;

/** Cron expressions from wrangler.jsonc. */
export const CRON = {
  queueDrain: "* * * * *",
  cleanup: "0 2 * * *",
} as const;

/** Storage layout in R2. Keys are stable so duplicate queue deliveries are harmless. */
export const R2_PREFIX = {
  templates: "templates",
  assets: "assets",
  certificates: "jobs",
} as const;

export function certificateR2Key(jobId: string, certId: string): string {
  return `${R2_PREFIX.certificates}/${jobId}/${certId}.pdf`;
}