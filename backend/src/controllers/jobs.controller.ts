import type { Context } from "hono";
import { downloadZip } from "client-zip";
import { HttpException } from "../exceptions/http.exception";
import { createPrismaClient } from "../configs/prisma";
import { ensureVisitor } from "../middlewares/identify";
import { rateLimit } from "../middlewares/rate-limit";
import { JobsRepository } from "../repositories/jobs.repository";
import { failPendingCertificates, processJob } from "../services/job-processing.service";
import { drain, enqueue, queueEnabled } from "../services/queue.service";
import { createRedis } from "../lib/redis";
import { createJobSchema } from "../DTOClasses/create-job.dto";
import { describeUnsupportedCharacters, findUnsupportedCharacters } from "@certora/shared";
import { newId, newCertificateId } from "../utilities/id";
import { ok } from "../utilities/response";
import { LIMITS, PROD_SAFE_INLINE_ROWS, certificateR2Key } from "../constants";
import type { AppEnv } from "../interfaces/env.interface";

export const createJobRateLimit = rateLimit(20, 60_000);

/** Every CSV cell goes through here, including names and error messages. */
function csvCell(value: string): string {
  const guarded = /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
  return '"' + guarded.replace(/"/g, '""') + '"';
}

/**
 * Production only: batches above the safe inline size must have a reachable
 * Redis queue, checked BEFORE any job/certificate row is written.
 */
async function assertQueueCapacity(c: Context<AppEnv>, rows: number): Promise<void> {
  const config = c.get("config");
  if (!config.isProduction || rows <= PROD_SAFE_INLINE_ROWS) return;

  if (!queueEnabled(c.env)) {
    throw HttpException.serviceUnavailable(
      "Batches above " + PROD_SAFE_INLINE_ROWS + " rows require the render queue, which is not configured",
    );
  }

  const redis = createRedis(c.env, { raw: true });
  if (!redis) {
    throw HttpException.serviceUnavailable("Batches above " + PROD_SAFE_INLINE_ROWS + " rows require the render queue");
  }
  try {
    await redis.ping();
  } catch {
    throw HttpException.serviceUnavailable("The render queue is unavailable; retry in a moment");
  }
}

export class JobsController {
  async list(c: Context<AppEnv>) {
    const ownerId = c.get("visitorId");
    // Rule 5: no proven ownership, no data.
    if (!ownerId) return ok(c, []);
    const repo = new JobsRepository(createPrismaClient(c.env));
    return ok(c, await repo.list(ownerId));
  }

  async show(c: Context<AppEnv>) {
    const ownerId = c.get("visitorId");
    if (!ownerId) throw HttpException.notFound("Batch not found");
    const id = c.req.param("id");
    if (!id) throw HttpException.notFound("Batch not found");
    const repo = new JobsRepository(createPrismaClient(c.env));
    const job = await repo.find(ownerId, id);
    if (!job) throw HttpException.notFound("Batch not found");
    return ok(c, job);
  }

  /** Creates a job, then renders it in the background. */
  async create(c: Context<AppEnv>) {
    const parsed = createJobSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      throw HttpException.unprocessable("Invalid batch", {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    const input = parsed.data;

    const unsupported = findUnsupportedCharacters(input.rows);
    const firstUnsupported = unsupported[0];
    if (firstUnsupported) {
      throw HttpException.unprocessable(describeUnsupportedCharacters(firstUnsupported), {
        issues: unsupported,
      });
    }

    const ownerId = await ensureVisitor(c);
    const prisma = createPrismaClient(c.env);

    // Ownership is part of the lookup, never a separate check.
    const template = await prisma.template.findFirst({
      where: { id: input.templateId, userId: ownerId },
      select: { id: true, page: true },
    });
    if (!template) throw HttpException.notFound("Template not found");

    // Must run before prisma.job.create / certificate.createMany.
    await assertQueueCapacity(c, input.rows.length);

    const jobId = newId();
    const expiresAt = new Date(Date.now() + LIMITS.retentionDays * 86_400_000);
    const snapshot = JSON.stringify({
      designName: input.designName,
      templateId: input.templateId,
      page: template.page,
      elements: input.elements,
    });

    await prisma.job.create({
      data: {
        id: jobId,
        userId: ownerId,
        designSnapshot: snapshot,
        status: "pending",
        total: input.rows.length,
        expiresAt,
      },
    });

    const year = new Date().getFullYear();
    const certificates = input.rows.map((row, index) => ({
      id: newId(),
      jobId,
      certId: newCertificateId(index + 1, year),
      seq: index + 1,
      rowData: JSON.stringify(row),
      status: "pending",
      attempts: 0,
    }));
    await prisma.certificate.createMany({ data: certificates });

    // Render in 25-row chunks through Redis when it is configured. The inline
    // fallback is only safe locally, or for production batches within the safe
    // inline size; larger production batches fail fast instead of wedging.
    const config = c.get("config");
    const rowCount = input.rows.length;
    const ids = certificates.map((certificate) => certificate.id);
    const task = (async () => {
      try {
        if (await enqueue(c.env, jobId, ids)) {
          await drain(c.env, 8);
          return;
        }
      } catch (error) {
        console.error({
          requestId: c.get("requestId"),
          jobId,
          message: "Queue unavailable after job creation",
          detail: error instanceof Error ? error.message : "unknown",
        });
        if (config.isProduction && rowCount > PROD_SAFE_INLINE_ROWS) {
          await failPendingCertificates(c.env, jobId, "Render queue unavailable");
          return;
        }
      }
      await processJob(c.env, jobId);
    })().catch((error: unknown) => {
      console.error({
        requestId: c.get("requestId"),
        jobId,
        message: error instanceof Error ? error.message : "Job processing failed",
      });
    });
    c.executionCtx.waitUntil(task);

    return ok(c, { id: jobId, total: input.rows.length }, 202);
  }

  /** Requeues failed rows and renders them again (safe to repeat). */
  async retry(c: Context<AppEnv>) {
    const ownerId = c.get("visitorId");
    if (!ownerId) throw HttpException.notFound("Batch not found");
    const id = c.req.param("id");
    if (!id) throw HttpException.notFound("Batch not found");

    const prisma = createPrismaClient(c.env);
    const job = await prisma.job.findFirst({
      where: { id, userId: ownerId },
      select: { id: true },
    });
    if (!job) throw HttpException.notFound("Batch not found");

    const failed = await prisma.certificate.count({ where: { jobId: id, status: "failed" } });
    if (failed === 0) return ok(c, { requeued: 0 });

    // The retry will requeue failed + still-pending rows: apply the same
    // production queue-capacity rule before mutating anything.
    const affected = await prisma.certificate.count({
      where: { jobId: id, status: { in: ["failed", "pending"] } },
    });
    await assertQueueCapacity(c, affected);

    await prisma.certificate.updateMany({
      where: { jobId: id, status: "failed" },
      data: { status: "pending", error: null },
    });
    await prisma.job.updateMany({ where: { id }, data: { status: "pending" } });

    // Include rows that were still pending so a dead-lettered chunk recovers.
    const pendingRows = await prisma.certificate.findMany({
      where: { jobId: id, status: "pending" },
      select: { id: true },
    });
    const pendingIds = pendingRows.map((row) => row.id);

    const task = (async () => {
      try {
        if (await enqueue(c.env, id, pendingIds)) {
          await drain(c.env, 2);
          return;
        }
      } catch (error) {
        console.error({
          requestId: c.get("requestId"),
          jobId: id,
          message: "Queue unavailable on retry",
          detail: error instanceof Error ? error.message : "unknown",
        });
        if (c.get("config").isProduction && affected > PROD_SAFE_INLINE_ROWS) {
          await failPendingCertificates(c.env, id, "Render queue unavailable");
          return;
        }
      }
      await processJob(c.env, id);
    })().catch((error: unknown) => {
      console.error({
        requestId: c.get("requestId"),
        jobId: id,
        message: error instanceof Error ? error.message : "Retry failed",
      });
    });
    c.executionCtx.waitUntil(task);

    return ok(c, { requeued: failed }, 202);
  }

  /** Streams a ZIP built from the finished certificates in R2. */
  async zip(c: Context<AppEnv>) {
    const ownerId = c.get("visitorId");
    if (!ownerId) throw HttpException.notFound("Batch not found");
    const id = c.req.param("id");
    if (!id) throw HttpException.notFound("Batch not found");

    const prisma = createPrismaClient(c.env);
    const job = await prisma.job.findFirst({
      where: { id, userId: ownerId },
      select: { id: true, status: true, total: true, expiresAt: true },
    });
    if (!job) throw HttpException.notFound("Batch not found");
    if (job.expiresAt.getTime() < Date.now() || job.status === "expired") {
      throw HttpException.gone("This batch has expired and its files were deleted");
    }
    if (job.status !== "completed") {
      throw HttpException.conflict("This batch is still being generated");
    }

    const certificates = await prisma.certificate.findMany({
      where: { jobId: id },
      orderBy: { seq: "asc" },
      select: { certId: true, r2Key: true, status: true, error: true },
    });

    const files: Array<{ name: string; input: ReadableStream | string; size?: number }> = [];
    let included = 0;
    for (const certificate of certificates) {
      if (certificate.status !== "done" || !certificate.r2Key) continue;
      const object = await c.env.FILES.get(certificate.r2Key);
      if (!object?.body) continue;
      files.push({ name: certificate.certId + ".pdf", input: object.body, size: object.size });
      included += 1;
    }

    const manifestLines = ["certificate_id,verification_url,status,error"];
    for (const certificate of certificates) {
      const url = "https://certora.shovan04.in/verify/" + encodeURIComponent(certificate.certId);
      manifestLines.push(
        [
          csvCell(certificate.certId),
          csvCell(url),
          csvCell(certificate.status),
          csvCell(certificate.error ?? ""),
        ].join(","),
      );
    }
    // UTF-8 BOM so Excel reads Bengali/Hindi names correctly.
    files.push({ name: "manifest.csv", input: "\uFEFF" + manifestLines.join("\n") + "\n" });

    const zip = downloadZip(files);
    return new Response(zip.body, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="certora-' + id + '.zip"',
        "Cache-Control": "private, no-store",
        "X-Certificates-Included": String(included),
      },
    });
  }
}

export const jobsController = new JobsController();