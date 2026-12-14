/** Worker bindings and secrets, mirrored from wrangler.jsonc + .env. */
export interface Env {
  DB: D1Database;
  FILES: R2Bucket;

  ENVIRONMENT?: string;
  /** Public frontend origin used for recovery links (never a request header). */
  FRONTEND_URL?: string;
  /** Test-only escape hatch; never set in production. */
  RATE_LIMIT_DISABLED?: string;

  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
}

export type AppEnvironment = "development" | "production";

/** Validated, typed view of the environment used by services. */
export interface AppConfig {
  environment: AppEnvironment;
  isProduction: boolean;
  frontendUrl: string;
  redis: { url: string; token: string } | null;
}

/** Hono context: bindings + per-request variables. */
export interface AppVariables {
  config: AppConfig;
  requestId: string;
  /** Derived from the session cookie by identify(); null when unproven. */
  visitorId: string | null;
}

export type AppEnv = {
  Bindings: Env;
  Variables: AppVariables;
};