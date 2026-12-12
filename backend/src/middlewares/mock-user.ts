import { createMiddleware } from "hono/factory";
import type { AppEnv, SessionUser } from "../interfaces/env.interface";

/**
 * Mock user middleware for development.
 * In production, this would be replaced with actual authentication.
 * Creates a deterministic test user for all requests.
 */
export const mockUser = createMiddleware<AppEnv>(async (c, next) => {
  const user: SessionUser = {
    id: "dev-user-001",
    email: "dev@example.com",
    name: "Development User",
  };
  c.set("user", user);
  await next();
});
