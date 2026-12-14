import type { Hono } from "hono";
import { csrf } from "hono/csrf";
import { cors } from "hono/cors";
import { API_PREFIX } from "../constants";
import type { AppConfig, AppEnv } from "../interfaces/env.interface";
import { healthRoutes } from "./health.routes";
import { templatesRoutes } from "./templates.routes";
import { assetsRoutes } from "./assets.routes";
import { sessionRoutes } from "./session.routes";
import { jobsRoutes } from "./jobs.routes";
import { identify } from "../middlewares/identify";
import { HttpException } from "../exceptions/http.exception";

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * The only browser origins allowed to call the API: the API host itself, the
 * configured FRONTEND_URL (exact match), and any loopback origin in
 * development. Everything else is rejected for CORS and CSRF.
 */
function isAllowedOrigin(origin: string, self: string, config: AppConfig): boolean {
  if (origin === self) return true;
  if (origin === config.frontendUrl) return true;
  return !config.isProduction && LOCAL_ORIGIN.test(origin);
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

  // Cross-origin API: the frontend lives on certora.shovan04.in and the API on
  // api.certora.shovan04.in, so credentials + CORS are required. Only the
  // configured FRONTEND_URL (plus localhost in development) is allowed.
  app.use(
    API_PREFIX + "/*",
    cors({
      origin: (origin, c) => {
        if (!origin) return undefined;
        const allowed = isAllowedOrigin(origin, new URL(c.req.url).origin, c.get("config"));
        return allowed ? origin : undefined;
      },
      credentials: true,
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type"],
      exposeHeaders: ["Content-Disposition", "X-Certificates-Included"],
      maxAge: 86_400,
    }),
  );

  // Same-origin POSTs only, then cookie-based visitor identity on every API
  // route. identify() also sets Cache-Control: private, no-store.
  //
  // Browsers send Sec-Fetch-Site, which hono/csrf checks first; the explicit
  // origin guard below also covers JSON POSTs.
  app.use(
    API_PREFIX + "/*",
    csrf({
      origin: (origin, c) => isAllowedOrigin(origin, new URL(c.req.url).origin, c.get("config")),
    }),
  );
  // hono/csrf only inspects form bodies. JSON POSTs are protected here so a
  // wrong Origin is rejected before any controller runs.
  app.use(API_PREFIX + "/*", async (c, next) => {
    if (UNSAFE_METHODS.has(c.req.method)) {
      const origin = c.req.header("Origin");
      if (origin && !isAllowedOrigin(origin, new URL(c.req.url).origin, c.get("config"))) {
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