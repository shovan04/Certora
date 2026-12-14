import { Hono } from "hono";
import { sessionController } from "../controllers/session.controller";
import { rateLimit } from "../middlewares/rate-limit";
import type { AppEnv } from "../interfaces/env.interface";

export const sessionRoutes = new Hono<AppEnv>();

sessionRoutes.post("/recovery-key", rateLimit(10, 60_000), (c) =>
  sessionController.createRecoveryKey(c),
);
sessionRoutes.post("/restore", rateLimit(5, 60_000), (c) => sessionController.restore(c));
sessionRoutes.post("/forget", (c) => sessionController.forget(c));
