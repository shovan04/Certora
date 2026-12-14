import type { Context } from "hono";
import { z } from "zod";
import { inspectRasterImage } from "@certora/shared";
import { R2_PREFIX } from "../constants";
import { HttpException } from "../exceptions/http.exception";
import { createPrismaClient } from "../configs/prisma";
import { ensureVisitor } from "../middlewares/identify";
import { newId, safeKeySegment } from "../utilities/id";
import { ok } from "../utilities/response";
import type { AppEnv } from "../interfaces/env.interface";

const MAX_ASSET_BYTES = 2 * 1024 * 1024;
// Decoded RGBA at 4 MP is ~16 MB; a 128 MB Worker also holds the template,
// fonts and the output PDF, so keep per-image memory well below that.
const MAX_IMAGE_EDGE = 2048;
const MAX_IMAGE_PIXELS = 4_000_000;

const uploadAssetSchema = z.object({
  kind: z.enum(["image", "font"]),
});

export class AssetsController {
  async upload(c: Context<AppEnv>) {
    const formData = await c.req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      throw HttpException.badRequest("No file uploaded");
    }
    if (file.size > MAX_ASSET_BYTES) {
      throw HttpException.payloadTooLarge("Asset exceeds 2 MB limit");
    }

    const parsed = uploadAssetSchema.safeParse({ kind: formData.get("kind") });
    if (!parsed.success) {
      throw HttpException.unprocessable("Unsupported asset kind", {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());

    // Images are fully decoded before they are stored: magic bytes alone are
    // not enough to reject truncated or corrupt files.
    let imageInfo: { format: "png" | "jpg"; width: number; height: number } | null = null;
    if (parsed.data.kind === "image") {
      try {
        imageInfo = await inspectRasterImage(bytes);
      } catch (error) {
        throw HttpException.unprocessable(
          error instanceof Error ? error.message : "The file is not a valid PNG/JPEG image",
        );
      }
      if (imageInfo.width > MAX_IMAGE_EDGE || imageInfo.height > MAX_IMAGE_EDGE) {
        throw HttpException.unprocessable(
          "Image dimensions exceed " + MAX_IMAGE_EDGE + "px per side",
        );
      }
      if (imageInfo.width * imageInfo.height > MAX_IMAGE_PIXELS) {
        throw HttpException.unprocessable("Image exceeds 4 megapixels");
      }
    }

    const ownerId = await ensureVisitor(c);
    const id = newId();
    const r2Key = R2_PREFIX.assets + "/" + parsed.data.kind + "/" + safeKeySegment(file.name) + "-" + id;

    await c.env.FILES.put(r2Key, bytes);

    const prisma = createPrismaClient(c.env);
    const asset = await prisma.asset.create({
      data: {
        id,
        userId: ownerId,
        kind: parsed.data.kind,
        name: file.name,
        r2Key,
      },
    });

    return ok(
      c,
      {
        id: asset.id,
        kind: asset.kind,
        name: asset.name,
        ...(imageInfo ? { width: imageInfo.width, height: imageInfo.height } : {}),
      },
      201,
    );
  }

  async list(c: Context<AppEnv>) {
    const ownerId = c.get("visitorId");
    if (!ownerId) return ok(c, []);
    const prisma = createPrismaClient(c.env);
    const assets = await prisma.asset.findMany({
      where: { userId: ownerId },
      orderBy: { createdAt: "desc" },
      select: { id: true, kind: true, name: true, createdAt: true },
    });
    return ok(c, assets);
  }
}

export const assetsController = new AssetsController();