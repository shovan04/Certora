import { QUEUE, QUEUE_KEYS } from "../constants";
import type { Env } from "../interfaces/env.interface";

/**
 * Pull-based queue consumer (TRD §7).
 *
 * Scheduled flow, implemented in phase 4:
 *  1. Lua script: requeue expired leases, claim up to QUEUE.batchSize ids.
 *  2. For each id: skip if done, render via shared/renderer, put to R2, update D1.
 *  3. Ack or retry until attempts reach QUEUE.maxAttempts, then move to q:dead.
 *  4. Stop at the time budget (QUEUE.runTimeBudgetMs) and let the next cron run continue.
 *
 * Delivery is at least once, so every step must be idempotent.
 */
export class QueueDrainService {
  async drain(env: Env): Promise<void> {
    if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) {
      console.warn("Queue drain skipped: Upstash Redis is not configured");
      return;
    }

    console.info({
      message: "Queue drain tick",
      keys: QUEUE_KEYS,
      batchSize: QUEUE.batchSize,
      leaseSeconds: QUEUE.leaseSeconds,
    });

    // TODO(phase-4): claim + render + ack loop.
  }
}

export const queueDrainService = new QueueDrainService();
