import { CRON } from "../constants";
import type { Env } from "../interfaces/env.interface";
import { cleanupExpiredService } from "./cleanup.service";
import { drain, reap } from "./queue.service";

/**
 * Cloudflare cron entry point. The queue drain runs every minute (reaping
 * abandoned leases first); cleanup runs once a day.
 */
export async function runScheduledTasks(cron: string, env: Env): Promise<void> {
  if (cron === CRON.queueDrain) {
    await reap(env);
    await drain(env, 8); // up to 200 certificates per run
    return;
  }

  if (cron === CRON.cleanup) {
    await cleanupExpiredService.run(env);
    return;
  }

  console.warn("Unhandled cron expression: " + cron);
}
