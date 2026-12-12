import { Hono } from "hono";
import { healthController } from "../controllers/health.controller";
import type { AppEnv } from "../interfaces/env.interface";

export const healthRoutes = new Hono<AppEnv>();

healthRoutes.get("/", (c) => healthController.check(c));
