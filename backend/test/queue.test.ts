import { describe, expect, it } from "vitest";
import {
  BUSY_KEY,
  DEAD_KEY,
  QUEUE_KEY,
  TRIES_KEY,
  drainChunks,
  enqueueChunks,
  reapChunks,
  type QueueStore,
} from "../src/services/queue.core";

/** Minimal in-memory Redis stand-in for the queue protocol. */
class MemoryStore implements QueueStore {
  private lists = new Map<string, string[]>();
  private hashes = new Map<string, Map<string, number>>();
  private kv = new Map<string, { value: string; expires: number | null }>();

  async llen(key: string) {
    return (this.lists.get(key) ?? []).length;
  }

  async lmove(key1: string, key2: string, from: "left" | "right", to: "left" | "right") {
    const source = this.lists.get(key1) ?? [];
    if (source.length === 0) return null;
    const value = from === "left" ? source.shift()! : source.pop()!;
    const target = this.lists.get(key2) ?? [];
    if (to === "left") target.unshift(value);
    else target.push(value);
    this.lists.set(key1, source);
    this.lists.set(key2, target);
    return value;
  }

  async lrange<T>(key: string, start: number, stop: number) {
    const list = this.lists.get(key) ?? [];
    return (stop === -1 ? list.slice(start) : list.slice(start, stop + 1)) as T[];
  }

  async lrem(key: string, _count: number, value: string) {
    const list = this.lists.get(key) ?? [];
    const index = list.indexOf(value);
    if (index === -1) return 0;
    list.splice(index, 1);
    return 1;
  }

  async rpush(key: string, ...values: string[]) {
    const list = this.lists.get(key) ?? [];
    list.push(...values);
    this.lists.set(key, list);
    return list.length;
  }

  async set(key: string, value: string, options?: { ex?: number }) {
    this.kv.set(key, { value, expires: options?.ex ? Date.now() + options.ex * 1000 : null });
    return "OK";
  }

  async del(key: string) {
    this.kv.delete(key);
    return 1;
  }

  async exists(key: string) {
    const entry = this.kv.get(key);
    if (!entry) return 0;
    if (entry.expires !== null && entry.expires < Date.now()) {
      this.kv.delete(key);
      return 0;
    }
    return 1;
  }

  hashSize(key: string) {
    return this.hashes.get(key)?.size ?? 0;
  }

  async hincrby(key: string, field: string, increment: number) {
    const hash = this.hashes.get(key) ?? new Map<string, number>();
    const value = (hash.get(field) ?? 0) + increment;
    hash.set(field, value);
    this.hashes.set(key, hash);
    return value;
  }

  async hdel(key: string, field: string) {
    return this.hashes.get(key)?.delete(field) ? 1 : 0;
  }
}

describe("queue dead letters", () => {
  it("tries 3 times, moves to certora:dead, then recovers on retry", async () => {
    const store = new MemoryStore();
    let attempts = 0;

    await enqueueChunks(store, "job-dead", ["a", "b", "c"]);

    for (let round = 0; round < 4; round += 1) {
      await drainChunks(store, 1, async () => {
        attempts += 1;
        throw new Error("render exploded");
      });
    }

    expect(attempts).toBe(3);
    expect(await store.llen(DEAD_KEY)).toBe(1);
    expect(await store.llen(QUEUE_KEY)).toBe(0);
    expect(await store.llen(BUSY_KEY)).toBe(0);

    // Retry after fixing the cause: reset rows and enqueue the chunk again.
    const processed: string[] = [];
    await enqueueChunks(store, "job-dead", ["a", "b", "c"]);
    const result = await drainChunks(store, 1, async (_jobId, ids) => {
      processed.push(...ids);
    });

    expect(result.processedChunks).toBe(1);
    expect(processed.sort()).toEqual(["a", "b", "c"]);
    expect(await store.llen(DEAD_KEY)).toBe(1); // kept for diagnostics
    expect(store.hashSize(TRIES_KEY)).toBe(0);
  });
});

describe("queue concurrency and recovery", () => {
  it("two concurrent drains never process a chunk twice", async () => {
    const store = new MemoryStore();
    const ids = Array.from({ length: 100 }, (_, index) => "cert-" + index);
    const processed: string[] = [];
    await enqueueChunks(store, "job-concurrent", ids);

    const processor = async (_jobId: string, chunk: string[]) => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      processed.push(...chunk);
    };

    await Promise.all([drainChunks(store, 2, processor), drainChunks(store, 2, processor)]);

    expect(processed.length).toBe(100);
    expect(new Set(processed).size).toBe(100);
    expect(await store.llen(QUEUE_KEY)).toBe(0);
  });

  it("reaps a chunk abandoned without a lease and leaves leased ones alone", async () => {
    const store = new MemoryStore();
    const abandoned = JSON.stringify({ id: "chunk-abandoned", jobId: "job-reap", ids: ["x"] });
    const leased = JSON.stringify({ id: "chunk-leased", jobId: "job-reap", ids: ["y"] });
    await store.rpush(BUSY_KEY, abandoned, leased);
    await store.set("certora:lease:chunk-leased", "1", { ex: 120 });

    const recovered = await reapChunks(store);

    expect(recovered).toBe(1);
    expect(await store.llen(QUEUE_KEY)).toBe(1);
    expect(await store.llen(BUSY_KEY)).toBe(1);
  });
});