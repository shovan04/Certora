import { createRedis, readRedisConfig } from "../lib/redis";
import { drainChunks, enqueueChunks, reapChunks, type QueueStore } from "./queue.core";
import { processCertificates } from "./job-processing.service";
import type { Env } from "../interfaces/env.interface";

/** Raw-string client (queue messages are JSON text, not Upstash objects). */
function store(env: Env): QueueStore | null {
  const redis = createRedis(env, { raw: true });
  // @upstash/redis implements the exact list/hash commands the core uses.
  return redis ? (redis as unknown as QueueStore) : null;
}

export function queueEnabled(env: Env): boolean {
  return readRedisConfig(env) !== null;
}

export async function enqueue(env: Env, jobId: string, ids: string[]): Promise<boolean> {
  const client = store(env);
  if (!client) return false;
  await enqueueChunks(client, jobId, ids);
  return true;
}

export async function drain(env: Env, maxChunks: number): Promise<void> {
  const client = store(env);
  if (!client) return;
  await drainChunks(client, maxChunks, (jobId, ids) => processCertificates(env, jobId, ids));
}

export async function reap(env: Env): Promise<void> {
  const client = store(env);
  if (!client) return;
  await reapChunks(client);
}
