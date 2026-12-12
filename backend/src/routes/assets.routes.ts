import { Hono } from "hono";
import { assetsController } from "../controllers/assets.controller";
import type { AppEnv } from "../interfaces/env.interface";

export const assetsRoutes = new Hono<AppEnv>();

assetsRoutes.post("/", (c) => assetsController.upload(c));
assetsRoutes.get("/", (c) => assetsController.list(c));
