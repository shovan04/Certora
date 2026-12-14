import type { D1Database } from "@cloudflare/workers-types";

export const saveKey = (db: D1Database, visitorId: string, keyHash: string) =>
  db.prepare(
    "INSERT INTO recovery_keys (visitor_id, key_hash) VALUES (?, ?) " +
    "ON CONFLICT(visitor_id) DO UPDATE SET key_hash = excluded.key_hash",
  ).bind(visitorId, keyHash).run();

export const findByKey = (db: D1Database, keyHash: string) =>
  db.prepare("SELECT visitor_id FROM recovery_keys WHERE key_hash = ?")
    .bind(keyHash).first<{ visitor_id: string }>();
