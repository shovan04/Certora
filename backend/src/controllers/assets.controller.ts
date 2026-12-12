import type { Context } from "hono";
import { z } from "zod";
import { R2_PREFIX } from "../constants";
import { HttpException } from "../exceptions/http.exception";
import { createPrismaClient } from "../configs/prisma";
import { newId, safeKeySegment } from "../utilities/id";
import { ok } from "../utilities/response";
import type { AppEnv } from "../interfaces/env.interface";

const uploadAssetSchema = z.object({
  kind: z.enum(["image", "font"]),
});

export class AssetsController {
  async upload(c: Context<AppEnv>) {
    const user = c.get("user");
    if (!user) {
      throw new Error("User not authenticated");
    }
    const formData = await c.req.formData();
    const file = formData.get("file");
    const kind = formData.get("kind");

    if (!file || !(file instanceof File)) {
      throw HttpException.badRequest("No file uploaded");
    }

    const parsed = uploadAssetSchema.parse({ kind });

    const id = newId();
    const r2Key = `${R2_PREFIX.assets}/${parsed.kind}/${safeKeySegment(file.name)}-${id}`;

    const bytes = new Uint8Array(await file.arrayBuffer());
    await c.env.FILES.put(r2Key, bytes);

    const prisma = createPrismaClient(c.env);
    const asset = await prisma.asset.create({
      data: {
        id,
        userId: user.id,
        kind: parsed.kind,
        name: file.name,
        r2Key,
      },
    });

    return ok(c, {
      id: asset.id,
      kind: asset.kind,
      name: asset.name,
    }, 201);
  }

  async list(c: Context<AppEnv>) {
    const user = c.get("user");
    if (!user) {
      throw new Error("User not authenticated");
    }
    const prisma = createPrismaClient(c.env);
    const assets = await prisma.asset.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        kind: true,
        name: true,
        createdAt: true,
      },
    });
    return ok(c, assets);
  }
}

export const assetsController = new AssetsController();