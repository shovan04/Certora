import { app } from "./src/index";
import type { Env } from "./src/interfaces/env.interface";
import { runScheduledTasks } from "./src/services/scheduled.service";

/**
 * Worker entry point. wrangler.jsonc points `main` here.
 * Binds the Hono fetch handler and the cron handlers; queue work is pulled from
 * Upstash Redis on the 1-minute cron rather than pushed by Cloudflare Queues.
 */
export default {
  fetch: (request: Request, env: Env, executionCtx: ExecutionContext): Response | Promise<Response> =>
    app.fetch(request, env, executionCtx),

  scheduled: (
    controller: ScheduledController,
    env: Env,
    executionCtx: ExecutionContext,
  ): void => {
    executionCtx.waitUntil(runScheduledTasks(controller.cron, env));
  },
} satisfies ExportedHandler<Env>;
