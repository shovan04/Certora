import { createMiddleware } from "hono/factory";
import type { Context } from "hono";
import { randomToken, sha256 } from "../utils/crypto";
import { readToken, saveToken } from "../utils/cookie";
import {
  createVisitor,
  createSession,
  findSession,
} from "../repositories/session.repository";
import type { AppEnv } from "../interfaces/env.interface";

/**
 * Rule 1: the server decides who the visitor is, from the cookie only.
 * Rule 4: private responses are never cached.
 * Rule 5: without proof of ownership, visitorId stays null and controllers
 * return nothing.
 */
export const identify = createMiddleware<AppEnv>(async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  c.set("visitorId", null);

  const token = readToken(c);
  if (token) {
    const row = await findSession(c.env.DB, await sha256(token));
    if (row) {
      c.set("visitorId", row.visitor_id);
      saveToken(c, token); // renew expiry
    }
  }
  await next();
});

export async function startSession(c: Context<AppEnv>, visitorId: string): Promise<void> {
  const token = randomToken();
  await createSession(c.env.DB, await sha256(token), visitorId);
  saveToken(c, token);
  c.set("visitorId", visitorId);
}

/** Call only when the visitor first saves something; keeps bots out of D1. */
export async function ensureVisitor(c: Context<AppEnv>): Promise<string> {
  const existing = c.get("visitorId");
  if (existing) return existing;
  const id = crypto.randomUUID();
  await createVisitor(c.env.DB, id);
  await startSession(c, id);
  return id;
}
