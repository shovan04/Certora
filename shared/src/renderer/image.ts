import { PDFDocument } from "pdf-lib";

export interface RasterImageInfo {
  format: "png" | "jpg";
  width: number;
  height: number;
}

function magic(bytes: Uint8Array): "png" | "jpg" | null {
  if (bytes.length > 7 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "png";
  }
  if (bytes.length > 2 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  return null;
}

/**
 * Fully decodes a PNG/JPEG (via pdf-lib, which validates the pixel data and
 * returns real dimensions). Throws when the bytes are not a valid image.
 */
export async function inspectRasterImage(bytes: Uint8Array): Promise<RasterImageInfo> {
  const format = magic(bytes);
  if (!format) throw new Error("Only PNG and JPEG images are supported");

  const doc = await PDFDocument.create();
  const image = format === "png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  if (!Number.isFinite(image.width) || !Number.isFinite(image.height) || image.width <= 0 || image.height <= 0) {
    throw new Error("Image has invalid dimensions");
  }
  return { format, width: image.width, height: image.height };
}
