import { z } from "zod";
import { elementSourceSchema } from "./element.schema";
import { dataRowsSchema } from "./row.schema";

/** Wire format shared by the editor, POST /api/jobs and the PDF renderer. */
export const certificateStyleSchema = z.object({
  fontFamily: z.string().min(1).max(80),
  fontSize: z.number().min(1).max(400),
  fontWeight: z.enum(["normal", "500", "600", "bold"]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Colour must be #rrggbb"),
  align: z.enum(["left", "center", "right"]),
  autoShrink: z.boolean(),
});

export const certificateElementSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(["text", "image", "certId", "qr"]),
  x: z.number().min(-10_000).max(10_000),
  y: z.number().min(-10_000).max(10_000),
  width: z.number().positive().max(10_000),
  height: z.number().positive().max(10_000),
  source: elementSourceSchema,
  style: certificateStyleSchema,
  /** Uploaded image asset (owned by the visitor) for image elements. */
  assetId: z.string().min(1).max(64).optional(),
});

/**
 * Inline processing cap. The queue worker (TRD §7) will lift this to 2,000.
 * Raising it now would risk exceeding the request CPU budget.
 */
export const MAX_INLINE_ROWS = 500;

export const createJobSchema = z.object({
  templateId: z.string().min(1).max(64),
  designName: z.string().min(1).max(200).default("Untitled design"),
  elements: z.array(certificateElementSchema).min(1).max(200),
  rows: dataRowsSchema.max(MAX_INLINE_ROWS),
});

export type CreateJobInput = z.infer<typeof createJobSchema>;
export type CertificateElement = z.infer<typeof certificateElementSchema>;
export type CertificateStyle = z.infer<typeof certificateStyleSchema>;