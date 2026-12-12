import type { Context } from "hono";
import type { AppEnv } from "../interfaces/env.interface";
import { healthService } from "../services/health.service";
import { ok } from "../utilities/response";

export class HealthController {
  async check(c: Context<AppEnv>) {
    const status = await healthService.getStatus(c.env, c.get("config"));
    return ok(c, status, status.status === "ok" ? 200 : 503);
  }
}

export const healthController = new HealthController();
