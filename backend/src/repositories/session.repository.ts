import type { D1Database } from "@cloudflare/workers-types";

/** Identity queries. Raw D1 per the identity plan; Prisma owns private tables. */

export const createVisitor = (db: D1Database, id: string) =>
  db.prepare("INSERT INTO visitors (id) VALUES (?)").bind(id).run();

export const createSession = (db: D1Database, tokenHash: string, visitorId: string) =>
  db.prepare("INSERT INTO sessions (token_hash, visitor_id) VALUES (?, ?)")
    .bind(tokenHash, visitorId).run();

export const findSession = (db: D1Database, tokenHash: string) =>
  db.prepare("SELECT visitor_id FROM sessions WHERE token_hash = ?")
    .bind(tokenHash).first<{ visitor_id: string }>();

export const deleteSession = (db: D1Database, tokenHash: string) =>
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
