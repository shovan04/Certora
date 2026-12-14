import { Hono } from "hono";
import { createJobRateLimit, jobsController } from "../controllers/jobs.controller";
import type { AppEnv } from "../interfaces/env.interface";

export const jobsRoutes = new Hono<AppEnv>();

jobsRoutes.get("/", (c) => jobsController.list(c));
jobsRoutes.post("/", createJobRateLimit, (c) => jobsController.create(c));
jobsRoutes.get("/:id", (c) => jobsController.show(c));
jobsRoutes.get("/:id/zip", (c) => jobsController.zip(c));
jobsRoutes.post("/:id/retry", createJobRateLimit, (c) => jobsController.retry(c));