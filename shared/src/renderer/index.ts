import { PDFDocument } from "pdf-lib";
import type { PageRotation } from "../coordinates";

export interface PdfPageInfo {
  index: number;
  width: number;
  height: number;
  rotation: PageRotation;
  cropBox: { x: number; y: number; width: number; height: number };
}

/** Raised for encrypted, corrupted or unsupported PDFs (PRD F3). */
export class PdfReadError extends Error {
  public readonly reason: "encrypted" | "corrupt" | "empty";
  constructor(reason: "encrypted" | "corrupt" | "empty", message: string) {
    super(message);
    this.name = "PdfReadError";
    this.reason = reason;
  }
}

/**
 * Inspect a template PDF so the editor can size its canvas from real page
 * geometry. This is also the upload validation path: a throw here means the
 * file is rejected before it ever reaches R2.
 */
export async function inspectPdf(bytes: Uint8Array): Promise<PdfPageInfo[]> {
  let document: PDFDocument;
  try {
    document = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unreadable PDF";
    const encrypted = /encrypt/i.test(message);
    throw new PdfReadError(encrypted ? "encrypted" : "corrupt", message);
  }

  const pages = document.getPages();
  if (pages.length === 0) {
    throw new PdfReadError("empty", "PDF has no pages");
  }

  return pages.map((page, index) => {
    const size = page.getSize();
    const crop = page.getCropBox();
    const rotation = normaliseRotation(page.getRotation().angle);
    return {
      index,
      width: size.width,
      height: size.height,
      rotation,
      cropBox: {
        x: crop.x,
        y: crop.y,
        width: crop.width,
        height: crop.height,
      },
    };
  });
}

function normaliseRotation(angle: number): PageRotation {
  const normalised = ((angle % 360) + 360) % 360;
  if (normalised === 90 || normalised === 180 || normalised === 270) {
    return normalised;
  }
  return 0;
}
export { createCertificateRenderer, VERIFY_BASE_URL } from "./certificate";
export type {
  CertificateRenderer,
  RenderAsset,
  RendererOptions,
  RenderInput,
  Script,
  ScriptFonts,
} from "./certificate";
export { inspectRasterImage } from "./image";
export type { RasterImageInfo } from "./image";
