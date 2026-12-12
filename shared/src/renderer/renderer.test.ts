import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { inspectPdf, PdfReadError } from "./index";

async function buildPdf(rotations: number[] = [0]): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  rotations.forEach((rotation, index) => {
    const page = document.addPage([595, 842]);
    page.setRotation({ type: "degrees", angle: rotation === 0 ? 0 : rotation } as never);
    if (index === 0) {
      page.setCropBox(10, 20, 575, 800);
    }
  });
  return document.save();
}

describe("inspectPdf", () => {
  it("reads page count, size, crop box and rotation", async () => {
    const bytes = await buildPdf([0, 90]);
    const pages = await inspectPdf(bytes);

    expect(pages).toHaveLength(2);
    expect(pages[0]).toMatchObject({
      index: 0,
      rotation: 0,
      cropBox: { x: 10, y: 20, width: 575, height: 800 },
    });
    expect(pages[1]?.rotation).toBe(90);
  });

  it("rejects files that are not PDFs", async () => {
    const bytes = new TextEncoder().encode("not a pdf at all");
    await expect(inspectPdf(bytes)).rejects.toBeInstanceOf(PdfReadError);
  });
});
