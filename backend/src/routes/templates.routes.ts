import { Hono } from "hono";
import { templatesController, uploadRateLimit } from "../controllers/templates.controller";
import type { AppEnv } from "../interfaces/env.interface";

export const templatesRoutes = new Hono<AppEnv>();

templatesRoutes.post("/", uploadRateLimit, (c) => templatesController.upload(c));
templatesRoutes.get("/", (c) => templatesController.list(c));
templatesRoutes.get("/:id/preview", (c) => templatesController.preview(c));
templatesRoutes.delete("/:id", (c) => templatesController.remove(c));
