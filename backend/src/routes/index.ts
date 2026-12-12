import type { Hono } from "hono";
import { API_PREFIX } from "../constants";
import type { AppEnv } from "../interfaces/env.interface";
import { healthRoutes } from "./health.routes";

/** Service metadata for direct Worker hits (wrangler dev, health probes). */
function registerRootRoutes(app: Hono<AppEnv>): void {
  app.get("/", (c) =>
    c.json({
      name: "certora-api",
      docs: "/api/health",
    }),
  );
}

/**
 * Mount every feature router here. Feature routers live in their own files
 * (health.routes.ts, templates.routes.ts, designs.routes.ts, jobs.routes.ts …)
 * and stay thin: parse input → call controller.
 */
export function registerRoutes(app: Hono<AppEnv>): void {
  registerRootRoutes(app);
  app.route(`${API_PREFIX}/health`, healthRoutes);
}
