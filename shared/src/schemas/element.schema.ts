import { z } from "zod";
import type { Element, ElementSource, ElementStyle } from "../types/element";

const idSchema = z.string().min(1).max(64);

export const elementSourceSchema: z.ZodType<ElementSource> = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("column"), column: z.string().min(1).max(200) }),
  z.object({ kind: z.literal("static"), value: z.string().max(5_000) }),
  z.object({ kind: z.literal("pattern"), pattern: z.string().min(1).max(500) }),
  z.object({ kind: z.literal("verifyLink") }),
  z.object({ kind: z.literal("random"), length: z.number().int().min(4).max(64) }),
]);

export const elementStyleSchema: z.ZodType<ElementStyle> = z.object({
  fontId: idSchema,
  size: z.number().min(1).max(400),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Colour must be #rrggbb"),
  align: z.enum(["left", "center", "right"]),
  autoShrink: z.boolean(),
});

/**
 * Positions are PDF points. The upper bounds leave room for large page sizes
 * (A0 is about 2384 x 3370 pt) while rejecting obviously invalid input.
 */
export const elementSchema: z.ZodType<Element> = z.object({
  id: idSchema,
  type: z.enum(["text", "image", "certId", "qr"]),
  x: z.number().min(-10_000).max(10_000),
  y: z.number().min(-10_000).max(10_000),
  width: z.number().positive().max(10_000),
  height: z.number().positive().max(10_000),
  source: elementSourceSchema,
  style: elementStyleSchema.optional(),
});

/** The editor caps designs so a single job snapshot stays small. */
export const elementListSchema = z.array(elementSchema).max(200);
