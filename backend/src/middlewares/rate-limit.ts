import { Ratelimit } from "@upstash/ratelimit";
import { createMiddleware } from "hono/factory";
import { HttpException } from "../exceptions/http.exception";
import { createRedis } from "../lib/redis";
import type { AppEnv } from "../interfaces/env.interface";

/**
 * Sliding-window rate limits. Uses Upstash Ratelimit when Redis is configured
 * (shared across isolates), and falls back to a per-isolate in-memory window
 * for local dev and tests.
 */
const limiters = new Map<string, Ratelimit>();

function getLimiter(env: AppEnv["Bindings"], max: number, windowMs: number): Ratelimit | null {
  const redis = createRedis(env);
  if (!redis) return null;
  const seconds = Math.max(1, Math.round(windowMs / 1000));
  const key = max + ":" + seconds;
  const existing = limiters.get(key);
  if (existing) return existing;
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(max, (seconds + " s") as `${number} s`),
    prefix: "certora:rl",
  });
  limiters.set(key, limiter);
  return limiter;
}

const buckets = new Map<string, { count: number; reset: number }>();

export const rateLimit = (max: number, windowMs: number) =>
  createMiddleware<AppEnv>(async (c, next) => {
    if (c.req.method !== "POST") return next();
    // Load tests only: set RATE_LIMIT_DISABLED=true in a test Worker env.
    // Production ignores the flag entirely.
    if (c.env.RATE_LIMIT_DISABLED === "true" && c.env.ENVIRONMENT !== "production") {
      return next();
    }

    const ip = c.req.header("cf-connecting-ip") ?? "local";
    const key = new URL(c.req.url).pathname + ":" + ip;
    const limiter = getLimiter(c.env, max, windowMs);

    if (limiter) {
      try {
        const { success } = await limiter.limit(key);
        if (!success) {
          throw new HttpException(429, "RATE_LIMITED", "Too many requests, slow down.");
        }
        return next();
      } catch (error) {
        if (error instanceof HttpException) throw error;
        // Redis unreachable must not turn every POST into a 500: degrade to the
        // per-isolate window below and keep the request path working.
        console.warn("Rate limiter unavailable, using in-memory window", {
          message: error instanceof Error ? error.message : "unknown",
        });
      }
    }

    const now = Date.now();
    const bucket = buckets.get(key);
    if (!bucket || bucket.reset <= now) {
      buckets.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      throw new HttpException(429, "RATE_LIMITED", "Too many requests, slow down.");
    }
    return next();
  });