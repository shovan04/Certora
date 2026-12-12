import { createMiddleware } from "hono/factory";
import { HttpException } from "../exceptions/http.exception";
import type { AppEnv } from "../interfaces/env.interface";

/**
 * Session gate for /api routes.
 *
 * TODO(auth): verify the signed HttpOnly session cookie (Google OAuth callback
 * sets it) and populate `c.get("user")`. Until then this fails closed, which is
 * the safe default for every protected route.
 */
export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const sessionCookie = c.req.header("cookie");
  if (!sessionCookie) {
    throw HttpException.unauthorized();
  }
  // TODO(auth): verify signature and load the session user.
  throw HttpException.unauthorized("Session verification is not implemented yet");
});
