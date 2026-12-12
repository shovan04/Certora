import type { Context } from "hono";
import { inspectPdf, PdfReadError } from "@certora/shared";
import { LIMITS, R2_PREFIX } from "../constants";
import { HttpException } from "../exceptions/http.exception";
import { toTemplateUploadException } from "../exceptions/pdf.exception";
import { createPrismaClient } from "../configs/prisma";
import { newId, safeKeySegment } from "../utilities/id";
import { ok } from "../utilities/response";
import type { AppEnv } from "../interfaces/env.interface";

export class TemplatesController {
  async upload(c: Context<AppEnv>) {
    const user = c.get("user");
    if (!user) {
      throw new Error("User not authenticated");
    }
    const formData = await c.req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      throw HttpException.badRequest("No file uploaded");
    }

    if (file.size > LIMITS.maxTemplateBytes) {
      throw HttpException.payloadTooLarge(`Template exceeds ${LIMITS.maxTemplateBytes / 1024 / 1024} MB limit`);
    }

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      throw HttpException.unprocessable("Only PDF files are supported");
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    let pages;
    try {
      pages = await inspectPdf(bytes);
    } catch (error) {
      if (error instanceof PdfReadError) {
        throw toTemplateUploadException(error);
      }
      throw HttpException.unprocessable("Failed to read PDF");
    }

    const pageStr = formData.get("page");
    const pageIndex = pageStr ? parseInt(pageStr as string, 10) : 0;
    
    if (isNaN(pageIndex) || pageIndex < 0) {
      throw HttpException.unprocessable("Invalid page number");
    }

    const page = pages[pageIndex];
    if (!page) {
      throw HttpException.unprocessable(`Page ${pageIndex} does not exist (PDF has ${pages.length} pages)`);
    }

    const id = newId();
    const r2Key = `${R2_PREFIX.templates}/${safeKeySegment(file.name)}-${id}.pdf`;

    await c.env.FILES.put(r2Key, bytes);

    const prisma = createPrismaClient(c.env);
    const template = await prisma.template.create({
      data: {
        id,
        userId: user.id,
        r2Key,
        page: pageIndex,
        width: page.width,
        height: page.height,
        rotation: page.rotation,
      },
    });

    return ok(c, {
      id: template.id,
      page: template.page,
      width: template.width,
      height: template.height,
      rotation: template.rotation,
      pageCount: pages.length,
    }, 201);
  }

  async list(c: Context<AppEnv>) {
    const user = c.get("user");
    if (!user) {
      throw new Error("User not authenticated");
    }
    const prisma = createPrismaClient(c.env);
    const templates = await prisma.template.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        page: true,
        width: true,
        height: true,
        rotation: true,
        createdAt: true,
      },
    });
    return ok(c, templates);
  }

  async preview(c: Context<AppEnv>) {
    const user = c.get("user");
    if (!user) {
      throw new Error("User not authenticated");
    }
    const id = c.req.param("id");

    const prisma = createPrismaClient(c.env);
    const template = await prisma.template.findFirst({
      where: { id, userId: user.id },
    });

    if (!template) {
      throw HttpException.notFound("Template not found");
    }

    const object = await c.env.FILES.get(template.r2Key);
    if (!object) {
      throw HttpException.notFound("Template file not found");
    }

    const bytes = await object.arrayBuffer();
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="template.pdf"`,
      },
    });
  }
}

export const templatesController = new TemplatesController();