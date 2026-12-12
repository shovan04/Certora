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
  UPSTASH_REDIS_REST_URL: optionalUrl,
  UPSTASH_REDIS_REST_TOKEN: optionalSecret,
  GOOGLE_CLIENT_ID: optionalSecret,
  GOOGLE_CLIENT_SECRET: optionalSecret,
  SESSION_SECRET: optionalSecret,
});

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

  const google =
    values.GOOGLE_CLIENT_ID && values.GOOGLE_CLIENT_SECRET
      ? { clientId: values.GOOGLE_CLIENT_ID, clientSecret: values.GOOGLE_CLIENT_SECRET }
      : null;

  return {
    environment,
    isProduction: environment === "production",
    redis,
    google,
    sessionSecret: values.SESSION_SECRET ?? null,
  };
}
