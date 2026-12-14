/**
 * Pure queue protocol (no Redis client, no Worker env) so the retry/dead-letter
 * behaviour can be unit-tested with an in-memory store.
 */
export const QUEUE_KEY = "certora:queue";
export const BUSY_KEY = "certora:busy";
export const DEAD_KEY = "certora:dead";
export const TRIES_KEY = "certora:tries";
export const CHUNK_SIZE = 25;
export const MAX_TRIES = 3;
export const LEASE_SECONDS = 120;

export interface QueueStore {
  llen(key: string): Promise<number>;
  lmove(key1: string, key2: string, from: "left" | "right", to: "left" | "right"): Promise<string | null>;
  lrange<T>(key: string, start: number, stop: number): Promise<T[]>;
  lrem(key: string, count: number, value: string): Promise<number>;
  rpush(key: string, ...values: string[]): Promise<number>;
  set(key: string, value: string, options?: { ex?: number }): Promise<unknown>;
  del(key: string): Promise<unknown>;
  exists(key: string): Promise<number>;
  hincrby(key: string, field: string, increment: number): Promise<number>;
  hdel(key: string, field: string): Promise<number>;
}

export interface ChunkMessage {
  id: string;
  jobId: string;
  ids: string[];
}

export interface DrainResult {
  chunks: number;
  processedChunks: number;
  deadLettered: number;
  retried: number;
}

const leaseKey = (id: string) => "certora:lease:" + id;

function parseMessage(raw: string): ChunkMessage | null {
  try {
    const message = JSON.parse(raw) as Partial<ChunkMessage>;
    if (!message.id || !message.jobId || !Array.isArray(message.ids)) return null;
    return { id: message.id, jobId: message.jobId, ids: message.ids };
  } catch {
    return null;
  }
}

/** Splits certificate ids into chunks and appends them to the queue. */
export async function enqueueChunks(
  store: QueueStore,
  jobId: string,
  ids: string[],
  chunkSize = CHUNK_SIZE,
): Promise<number> {
  const messages: string[] = [];
  for (let index = 0; index < ids.length; index += chunkSize) {
    const message: ChunkMessage = {
      id: crypto.randomUUID(),
      jobId,
      ids: ids.slice(index, index + chunkSize),
    };
    messages.push(JSON.stringify(message));
  }
  if (messages.length > 0) await store.rpush(QUEUE_KEY, ...messages);
  return messages.length;
}

/**
 * Moves up to maxChunks messages from QUEUE to BUSY and processes them.
 * A failing chunk is retried up to MAX_TRIES times, then moved to DEAD.
 */
export async function drainChunks(
  store: QueueStore,
  maxChunks: number,
  process: (jobId: string, ids: string[]) => Promise<void>,
  options: { maxTries?: number } = {},
): Promise<DrainResult> {
  const maxTries = options.maxTries ?? MAX_TRIES;
  const result: DrainResult = { chunks: 0, processedChunks: 0, deadLettered: 0, retried: 0 };

  for (let n = 0; n < maxChunks; n += 1) {
    const raw = await store.lmove(QUEUE_KEY, BUSY_KEY, "left", "right");
    if (!raw) break;
    result.chunks += 1;

    const message = parseMessage(raw);
    if (!message) {
      await store.lrem(BUSY_KEY, 1, raw);
      continue;
    }

    await store.set(leaseKey(message.id), "1", { ex: LEASE_SECONDS });
    const tries = await store.hincrby(TRIES_KEY, message.id, 1);

    if (tries > maxTries) {
      await store.rpush(DEAD_KEY, raw);
      await store.lrem(BUSY_KEY, 1, raw);
      await store.hdel(TRIES_KEY, message.id);
      await store.del(leaseKey(message.id));
      result.deadLettered += 1;
      continue;
    }

    try {
      await process(message.jobId, message.ids);
      await store.lrem(BUSY_KEY, 1, raw);
      await store.hdel(TRIES_KEY, message.id);
      await store.del(leaseKey(message.id));
      result.processedChunks += 1;
    } catch {
      await store.del(leaseKey(message.id));
      if (await store.lrem(BUSY_KEY, 1, raw)) {
        await store.rpush(QUEUE_KEY, raw);
        result.retried += 1;
      }
    }
  }

  return result;
}

/** Returns chunks abandoned by a Worker that was cut off before finishing. */
export async function reapChunks(store: QueueStore): Promise<number> {
  const busy = await store.lrange<string>(BUSY_KEY, 0, -1);
  let recovered = 0;
  for (const raw of busy) {
    const message = parseMessage(raw);
    if (!message) {
      await store.lrem(BUSY_KEY, 1, raw);
      continue;
    }
    if (await store.exists(leaseKey(message.id))) continue;
    if (await store.lrem(BUSY_KEY, 1, raw)) {
      await store.rpush(QUEUE_KEY, raw);
      recovered += 1;
    }
  }
  return recovered;
}