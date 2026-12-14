import type { Hono } from "hono";
import { csrf } from "hono/csrf";
import { API_PREFIX } from "../constants";
import type { AppEnv } from "../interfaces/env.interface";
import { healthRoutes } from "./health.routes";
import { templatesRoutes } from "./templates.routes";
import { assetsRoutes } from "./assets.routes";
import { sessionRoutes } from "./session.routes";
import { jobsRoutes } from "./jobs.routes";
import { identify } from "../middlewares/identify";
import { HttpException } from "../exceptions/http.exception";

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Same rule for hono/csrf and the explicit origin guard below. */
function isAllowedOrigin(origin: string, self: string): boolean {
  if (origin === self) return true;
  return LOCAL_ORIGIN.test(self) && LOCAL_ORIGIN.test(origin);
}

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
  app.route(API_PREFIX + "/health", healthRoutes);

  // Same-origin POSTs only, then cookie-based visitor identity on every API
  // route. identify() also sets Cache-Control: private, no-store.
  //
  // The Astro dev proxy rewrites the upstream origin to 127.0.0.1:8787 while
  // the browser still sends Origin: http://localhost:4321, so local origins
  // are accepted outside production. Browsers also send Sec-Fetch-Site, which
  // hono/csrf checks first.
  app.use(
    API_PREFIX + "/*",
    csrf({
      origin: (origin, c) => isAllowedOrigin(origin, new URL(c.req.url).origin),
    }),
  );
  // hono/csrf only inspects form bodies. JSON POSTs are protected here so a
  // wrong Origin is rejected before any controller runs.
  app.use(API_PREFIX + "/*", async (c, next) => {
    if (UNSAFE_METHODS.has(c.req.method)) {
      const origin = c.req.header("Origin");
      if (origin && !isAllowedOrigin(origin, new URL(c.req.url).origin)) {
        throw HttpException.forbidden("Cross-origin request rejected");
      }
    }
    return next();
  });
  app.use(API_PREFIX + "/*", identify);

  app.route(API_PREFIX + "/templates", templatesRoutes);
  app.route(API_PREFIX + "/assets", assetsRoutes);
  app.route(API_PREFIX + "/jobs", jobsRoutes);
  app.route(API_PREFIX, sessionRoutes);
}