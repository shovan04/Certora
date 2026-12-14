import type { Context } from "hono";
import { restoreSchema } from "@certora/shared";
import { HttpException } from "../exceptions/http.exception";
import { saveKey, findByKey } from "../repositories/recovery.repository";
import { deleteSession } from "../repositories/session.repository";
import { startSession } from "../middlewares/identify";
import { randomToken, sha256 } from "../utils/crypto";
import { readToken, clearToken } from "../utils/cookie";
import { ok } from "../utilities/response";
import type { AppEnv } from "../interfaces/env.interface";

export class SessionController {
  /** Creates a new recovery key and cancels the previous one. */
  async createRecoveryKey(c: Context<AppEnv>) {
    const id = c.get("visitorId");
    if (!id) throw HttpException.notFound("Nothing to recover yet");
    const key = randomToken();
    await saveKey(c.env.DB, id, await sha256(key));
    // Always the configured frontend: a proxy/host header must never move
    // the recovery link to an attacker-controlled origin.
    return ok(c, { link: c.get("config").frontendUrl + "/restore#" + key });
  }

  async restore(c: Context<AppEnv>) {
    const body = restoreSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) throw HttpException.badRequest("Invalid link");
    const row = await findByKey(c.env.DB, await sha256(body.data.key));
    if (!row) throw HttpException.notFound("Invalid link");
    await startSession(c, row.visitor_id);
    return ok(c, { ok: true });
  }

  async forget(c: Context<AppEnv>) {
    const token = readToken(c);
    if (token) await deleteSession(c.env.DB, await sha256(token));
    clearToken(c);
    return ok(c, { ok: true });
  }
}

export const sessionController = new SessionController();