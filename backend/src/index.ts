import { Hono } from "hono";
import { logger } from "hono/logger";
import { API_PREFIX } from "./constants";
import { errorHandler } from "./middlewares/error-handler";
import { requestContext } from "./middlewares/request-context";
import { registerRoutes } from "./routes";
import type { AppEnv } from "./interfaces/env.interface";
import { fail } from "./utilities/response";

/**
 * Hono application. The Worker binding lives in ../server.ts.
 * Middleware order: logger → request context → routes → error handler.
 */
export const app = new Hono<AppEnv>();

app.use("*", logger());
app.use("*", requestContext);

app.notFound((c) => fail(c, "NOT_FOUND", "Route not found", 404));
app.onError(errorHandler);

registerRoutes(app);

/** Exposed for tests and for composition into the Worker export. */
export default app;

// Keep the prefix exported so future routers share one source of truth.
export { API_PREFIX };
