import { LIMITS } from "../constants";
import type { Env } from "../interfaces/env.interface";

/**
 * Daily cleanup (TRD §10): delete certificate files for expired jobs.
 * Verification rows stay in D1; only R2 objects go away.
 */
export class CleanupExpiredService {
  async run(env: Env): Promise<void> {
    const cutoff = new Date(Date.now() - LIMITS.retentionDays * 24 * 60 * 60 * 1000);

    const expired = await env.DB.prepare(
      "SELECT id FROM jobs WHERE expires_at < ? LIMIT 100",
    )
      .bind(cutoff.toISOString())
      .all<{ id: string }>();

    if (expired.results.length === 0) return;

    // TODO(phase-6): list and delete R2 objects under jobs/{jobId}/, then null r2_key.
    console.info({ message: "Cleanup tick", expiredJobs: expired.results.length });
  }
}

export const cleanupExpiredService = new CleanupExpiredService();
