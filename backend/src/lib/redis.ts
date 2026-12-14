import { Redis } from "@upstash/redis/cloudflare";
import type { Env } from "../interfaces/env.interface";

export interface RedisCredentials {
  url: string;
  token: string;
}

export interface RedisClientOptions {
  /**
   * Queue consumers move raw JSON strings between lists, so they need the
   * Upstash codec disabled. Default keeps Upstash's automatic (de)serialization.
   */
  raw?: boolean;
}

/** Reads the Upstash credentials from the Worker bindings; null when unset. */
export function readRedisConfig(env: Env): RedisCredentials | null {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

export function createRedisClient(
  credentials: RedisCredentials,
  options: RedisClientOptions = {},
): Redis {
  return new Redis({
    url: credentials.url,
    token: credentials.token,
    automaticDeserialization: !options.raw,
  });
}

/** Client for the current Worker env, or null when Upstash is not configured. */
export function createRedis(env: Env, options: RedisClientOptions = {}): Redis | null {
  const credentials = readRedisConfig(env);
  return credentials ? createRedisClient(credentials, options) : null;
}

// Workers isolates are short-lived; one client per isolate avoids re-creating
// the HTTP transport for every queue tick or rate-limit check.
let cached: { key: string; client: Redis } | null = null;

export function getRedis(env: Env): Redis | null {
  const credentials = readRedisConfig(env);
  if (!credentials) return null;
  const key = credentials.url + "|" + credentials.token.slice(-6);
  if (cached && cached.key === key) return cached.client;
  const client = createRedisClient(credentials);
  cached = { key, client };
  return client;
}
