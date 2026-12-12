/** Worker bindings and secrets, mirrored from wrangler.jsonc + .dev.vars. */
export interface Env {
  DB: D1Database;
  FILES: R2Bucket;

  ENVIRONMENT?: string;

  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;

  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;

  SESSION_SECRET?: string;
}

export type AppEnvironment = "development" | "production";

/** Validated, typed view of the environment used by services. */
export interface AppConfig {
  environment: AppEnvironment;
  isProduction: boolean;
  redis: { url: string; token: string } | null;
  google: { clientId: string; clientSecret: string } | null;
  sessionSecret: string | null;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
}

/** Hono context: bindings + per-request variables. */
export interface AppVariables {
  config: AppConfig;
  requestId: string;
  user?: SessionUser;
}

export type AppEnv = {
  Bindings: Env;
  Variables: AppVariables;
};
