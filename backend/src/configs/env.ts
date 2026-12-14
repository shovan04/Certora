import { z } from "zod";
import type { AppConfig, AppEnvironment, Env } from "../interfaces/env.interface";

const optionalSecret = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().min(1).optional(),
);

const optionalUrl = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.url().optional(),
);

/** Shape of the string-only part of the Worker environment. */
const RawEnvSchema = z.object({
  ENVIRONMENT: z.enum(["development", "production"]).optional(),
  FRONTEND_URL: optionalUrl,
  RATE_LIMIT_DISABLED: optionalSecret,
  UPSTASH_REDIS_REST_URL: optionalUrl,
  UPSTASH_REDIS_REST_TOKEN: optionalSecret,
});

const DEFAULT_FRONTEND_URL = "https://certora.shovan04.in";

/**
 * Validate and normalise the environment once per request (configs middleware).
 * Missing third-party secrets are allowed so the scaffold boots before
 * credentials exist; features that need them must check for null.
 */
export function parseEnv(env: Env): AppConfig {
  const parsed = RawEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${parsed.error.issues[0]?.message ?? "unknown issue"}`);
  }

  const values = parsed.data;
  const environment: AppEnvironment =
    values.ENVIRONMENT === "production" ? "production" : "development";

  const redis =
    values.UPSTASH_REDIS_REST_URL && values.UPSTASH_REDIS_REST_TOKEN
      ? { url: values.UPSTASH_REDIS_REST_URL, token: values.UPSTASH_REDIS_REST_TOKEN }
      : null;

  return {
    environment,
    isProduction: environment === "production",
    frontendUrl: (values.FRONTEND_URL ?? DEFAULT_FRONTEND_URL).replace(/\/+$/, ""),
    redis,
  };
}