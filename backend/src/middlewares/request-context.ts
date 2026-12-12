import { createMiddleware } from "hono/factory";
import { parseEnv } from "../configs/env";
import type { AppEnv } from "../interfaces/env.interface";

/**
 * Attaches a request id (for logs and error envelopes) and the validated
 * environment config to the Hono context.
 */
export const requestContext = createMiddleware<AppEnv>(async (c, next) => {
  const requestId = c.req.header("cf-ray") ?? crypto.randomUUID();
  c.set("requestId", requestId);
  c.set("config", parseEnv(c.env));
  await next();
});
