import type { Hono } from "hono";
import { API_PREFIX } from "../constants";
import type { AppEnv } from "../interfaces/env.interface";
import { healthRoutes } from "./health.routes";
import { templatesRoutes } from "./templates.routes";
import { assetsRoutes } from "./assets.routes";
import { mockUser } from "../middlewares/mock-user";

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
 * and stay thin: parse input → call controller.
 */
export function registerRoutes(app: Hono<AppEnv>): void {
  registerRootRoutes(app);
  app.route(`${API_PREFIX}/health`, healthRoutes);
  
  // Apply mock user middleware to all API routes (except health)
  app.use(`${API_PREFIX}/*`, mockUser);
  
  app.route(`${API_PREFIX}/templates`, templatesRoutes);
  app.route(`${API_PREFIX}/assets`, assetsRoutes);
}
