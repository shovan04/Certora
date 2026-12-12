import { CRON } from "../constants";
import type { Env } from "../interfaces/env.interface";
import { cleanupExpiredService } from "./cleanup.service";
import { queueDrainService } from "./queue-drain.service";

/**
 * Cloudflare cron entry point. Each trigger maps to exactly one task so a slow
 * task cannot starve the other.
 */
export async function runScheduledTasks(cron: string, env: Env): Promise<void> {
  if (cron === CRON.queueDrain) {
    await queueDrainService.drain(env);
    return;
  }

  if (cron === CRON.cleanup) {
    await cleanupExpiredService.run(env);
    return;
  }

  console.warn(`Unhandled cron expression: ${cron}`);
}
