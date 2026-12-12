import { APP_VERSION } from "../constants";
import type { AppConfig, Env } from "../interfaces/env.interface";

export type DependencyState = "up" | "down" | "skipped";

export interface HealthStatus {
  status: "ok" | "degraded";
  version: string;
  environment: AppConfig["environment"];
  timestamp: string;
  checks: {
    database: DependencyState;
    redis: DependencyState;
  };
}

export class HealthService {
  async getStatus(env: Env, config: AppConfig): Promise<HealthStatus> {
    const database = await this.checkDatabase(env);
    const redis = await this.checkRedis(config);

    return {
      status: database === "up" ? "ok" : "degraded",
      version: APP_VERSION,
      environment: config.environment,
      timestamp: new Date().toISOString(),
      checks: { database, redis },
    };
  }

  private async checkDatabase(env: Env): Promise<DependencyState> {
    try {
      await env.DB.prepare("SELECT 1 AS ok").first();
      return "up";
    } catch {
      return "down";
    }
  }

  private async checkRedis(config: AppConfig): Promise<DependencyState> {
    if (!config.redis) return "skipped";
    try {
      const { Redis } = await import("@upstash/redis");
      const redis = new Redis({ url: config.redis.url, token: config.redis.token });
      const pong = await redis.ping();
      return pong === "PONG" ? "up" : "down";
    } catch {
      return "down";
    }
  }
}

export const healthService = new HealthService();
