import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Context } from "hono";
import type { AppEnv } from "../interfaces/env.interface";

// __Host- prefix: Secure, no Domain, Path=/ — the browser binds it to this host.
const NAME = "__Host-visitor";
const MAX_AGE = 60 * 60 * 24 * 400;

export const readToken = (c: Context<AppEnv>): string | undefined =>
  getCookie(c, NAME);

export const saveToken = (c: Context<AppEnv>, token: string): void =>
  setCookie(c, NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    path: "/",
    maxAge: MAX_AGE,
  });

export const clearToken = (c: Context<AppEnv>): void => {
  deleteCookie(c, NAME, { path: "/", secure: true });
};
