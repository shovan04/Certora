import {
  createCertificateRenderer,
  type CertificateElement,
  type RendererOptions,
} from "@certora/shared";
import { createPrismaClient } from "../configs/prisma";
import { certificateR2Key } from "../constants";
import { SCRIPT_FONTS } from "../assets/fonts";
import type { Env } from "../interfaces/env.interface";

interface DesignSnapshot {
  designName: string;
  templateId: string;
  page: number;
  elements: CertificateElement[];
}

function parseSnapshot(value: string): DesignSnapshot | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== "object" || parsed === null) return null;
    const data = parsed as Partial<DesignSnapshot>;
    if (!data.templateId || !Array.isArray(data.elements)) return null;
    return {
      designName: typeof data.designName === "string" ? data.designName : "Untitled design",
      templateId: data.templateId,
      page: typeof data.page === "number" ? data.page : 0,
      elements: data.elements,
    };
  } catch {
    return null;
  }
}

function imageFormat(bytes: Uint8Array): "png" | "jpg" | null {
  if (bytes.length > 3 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e) {
    return "png";
  }
  if (bytes.length > 2 && bytes[0] === 0xff && bytes[1] === 0xd8) return "jpg";
  return null;
}

/**
 * Renders the given pending certificates (default: all pending) and leaves the
 * job completed only when no row is left pending. Safe to run twice.
 */
export async function processCertificates(
  env: Env,
  jobId: string,
  ids?: string[],
): Promise<void> {
  const prisma = createPrismaClient(env);
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) return;
  if (job.status === "completed" || job.status === "expired") return;

  if (job.expiresAt.getTime() < Date.now()) {
    await prisma.certificate.updateMany({
      where: { jobId, status: "pending" },
      data: { status: "failed", error: "Batch expired before rendering" },
    });
    await prisma.job.updateMany({ where: { id: jobId }, data: { status: "expired" } });
    return;
  }

  await prisma.job.updateMany({ where: { id: jobId }, data: { status: "processing" } });

  const failAll = async (message: string) => {
    await prisma.certificate.updateMany({
      where: { jobId, status: "pending" },
      data: { status: "failed", error: message.slice(0, 500) },
    });
    await finalizeJob(env, jobId);
  };

  const snapshot = parseSnapshot(job.designSnapshot);
  if (!snapshot) return failAll("Saved design could not be read");

  const template = await prisma.template.findFirst({
    where: { id: snapshot.templateId, userId: job.userId },
  });
  if (!template) return failAll("Template not found");

  const object = await env.FILES.get(template.r2Key);
  if (!object) return failAll("Template file missing from storage");

  // Assets are resolved with the owner in the query, so another visitor's
  // image can never be embedded.
  const assets: RendererOptions["assets"] = async (assetId) => {
    const asset = await prisma.asset.findFirst({
      where: { id: assetId, userId: job.userId },
      select: { r2Key: true },
    });
    if (!asset) return null;
    const stored = await env.FILES.get(asset.r2Key);
    if (!stored) return null;
    const bytes = new Uint8Array(await stored.arrayBuffer());
    const format = imageFormat(bytes);
    return format ? { bytes, format } : null;
  };

  let renderer;
  try {
    renderer = await createCertificateRenderer(
      new Uint8Array(await object.arrayBuffer()),
      snapshot.page,
      { fonts: SCRIPT_FONTS, assets },
    );
  } catch (error) {
    return failAll(error instanceof Error ? error.message : "Could not read the template");
  }

  const pending = await prisma.certificate.findMany({
    where: {
      jobId,
      status: "pending",
      ...(ids ? { id: { in: ids } } : {}),
    },
    orderBy: { seq: "asc" },
  });

  const now = new Date();
  for (const certificate of pending) {
    try {
      const row = JSON.parse(certificate.rowData) as Record<string, string>;
      const pdf = await renderer.render({
        elements: snapshot.elements,
        row,
        seq: certificate.seq,
        certId: certificate.certId,
        now,
      });
      const key = certificateR2Key(jobId, certificate.certId);
      await env.FILES.put(key, pdf);
      await prisma.certificate.updateMany({
        where: { id: certificate.id, status: "pending" },
        data: { status: "done", r2Key: key, attempts: { increment: 1 }, error: null },
      });
    } catch (error) {
      await prisma.certificate.updateMany({
        where: { id: certificate.id },
        data: {
          status: "failed",
          attempts: { increment: 1 },
          error: (error instanceof Error ? error.message : "Render failed").slice(0, 500),
        },
      });
    }
  }

  await finalizeJob(env, jobId);
}

/** A job is complete only when no row is pending or processing. */
export async function finalizeJob(env: Env, jobId: string): Promise<void> {
  const prisma = createPrismaClient(env);
  const remaining = await prisma.certificate.count({
    where: { jobId, status: { in: ["pending", "processing"] } },
  });
  if (remaining > 0) return;
  await prisma.job.updateMany({
    where: { id: jobId, status: { in: ["pending", "processing"] } },
    data: { status: "completed" },
  });
}

/** Marks every pending row failed (used when the queue is gone in production). */
export async function failPendingCertificates(
  env: Env,
  jobId: string,
  message: string,
): Promise<void> {
  const prisma = createPrismaClient(env);
  await prisma.certificate.updateMany({
    where: { jobId, status: "pending" },
    data: { status: "failed", error: message.slice(0, 500) },
  });
  await finalizeJob(env, jobId);
}

/** Inline fallback used when Upstash is not configured. */
export async function processJob(env: Env, jobId: string): Promise<void> {
  await processCertificates(env, jobId);
}