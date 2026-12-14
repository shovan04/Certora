import { readFileSync } from "node:fs";
import { PDFDict, PDFDocument, PDFName, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { createCertificateRenderer } from "./certificate";
import type { CertificateElement } from "../schemas/job.schema";

async function baseFontNames(pdf: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(pdf);
  const names: string[] = [];
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFDict)) continue;
    const baseFont = object.lookup(PDFName.of("BaseFont"));
    if (baseFont) names.push(String(baseFont));
  }
  return names;
}

const fontBytes = (name: string) =>
  new Uint8Array(readFileSync(new URL("../../../backend/assets/fonts/" + name, import.meta.url)));

const FONTS = {
  latin: {
    regular: fontBytes("NotoSans-Regular.ttf"),
    bold: fontBytes("NotoSans-Bold.ttf"),
  },
  bengali: {
    regular: fontBytes("NotoSansBengali-Regular.ttf"),
    bold: fontBytes("NotoSansBengali-Bold.ttf"),
  },
  devanagari: {
    regular: fontBytes("NotoSansDevanagari-Regular.ttf"),
    bold: fontBytes("NotoSansDevanagari-Bold.ttf"),
  },
};

const STYLE = {
  fontFamily: "Helvetica",
  fontSize: 20,
  fontWeight: "bold" as const,
  color: "#171f33",
  align: "left" as const,
  autoShrink: true,
};

const ELEMENTS: CertificateElement[] = [
  {
    id: "e1",
    type: "text",
    x: 60,
    y: 120,
    width: 420,
    height: 40,
    source: { kind: "column", column: "name" },
    style: STYLE,
  },
  {
    id: "e2",
    type: "certId",
    x: 60,
    y: 180,
    width: 300,
    height: 24,
    source: { kind: "pattern", pattern: "CERT-{YYYY}-{seq:4}" },
    style: { ...STYLE, fontSize: 12, fontWeight: "normal", autoShrink: false },
  },
  {
    id: "e3",
    type: "qr",
    x: 430,
    y: 40,
    width: 100,
    height: 100,
    source: { kind: "verifyLink" },
    style: { ...STYLE, fontSize: 10, fontWeight: "normal", autoShrink: false },
  },
];

async function template(rotation = 0): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  if (rotation) page.setRotation({ type: "degrees", angle: rotation } as never);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText("Template", { x: 40, y: 740, size: 24, font });
  return doc.save();
}

describe("createCertificateRenderer", () => {
  it("renders a certificate page from a template", async () => {
    const renderer = await createCertificateRenderer(await template(), 0);
    const pdf = await renderer.render({
      elements: ELEMENTS,
      row: { name: "Ada Lovelace" },
      seq: 1,
      certId: "CERT-2026-0001-ABCDE",
    });

    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBe(1);
    const [page] = doc.getPages();
    expect(page?.getSize()).toMatchObject({ width: 612, height: 792 });
  });

  it("renders on a rotated page without throwing", async () => {
    const renderer = await createCertificateRenderer(await template(90), 0);
    await expect(
      renderer.render({
        elements: ELEMENTS,
        row: { name: "Rafiul Islam" },
        seq: 2,
        certId: "CERT-2026-0002-BCDEF",
      }),
    ).resolves.toBeInstanceOf(Uint8Array);
  });

  it("keeps deterministic values for a fixed cert id", async () => {
    const renderer = await createCertificateRenderer(await template(), 0);
    const input = {
      elements: ELEMENTS,
      row: { name: "Meera Nair" },
      seq: 3,
      certId: "CERT-2026-0003-CDEFG",
    };
    const a = await renderer.render(input);
    const b = await renderer.render(input);
    expect(a).toEqual(b);
  });
});
describe("Indic fonts and images", () => {
  const ELEMENT = (text: string): CertificateElement => ({
    id: "indic",
    type: "text",
    x: 50,
    y: 150,
    width: 480,
    height: 80,
    source: { kind: "static", value: text },
    style: { ...STYLE, fontSize: 28 },
  });

  const latinOnly = async () => {
    const renderer = await createCertificateRenderer(await template(), 0);
    return renderer.render({ elements: [ELEMENT("Latin Name")], row: {}, seq: 1, certId: "C1" });
  };

  it("embeds Bengali and Devanagari fonts and renders the names", async () => {
    const renderer = await createCertificateRenderer(await template(), 0, { fonts: FONTS });
    const bengali = await renderer.render({
      elements: [ELEMENT("শিক্ষা কিরণ")],
      row: {},
      seq: 1,
      certId: "C1",
    });
    const hindi = await renderer.render({
      elements: [ELEMENT("क्षितिज")],
      row: {},
      seq: 1,
      certId: "C2",
    });

    for (const pdf of [bengali, hindi]) {
      expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
      expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
    }

    // The embedded BaseFont name proves the Noto font was added.
    const plain = await latinOnly();
    expect(bengali.length).toBeGreaterThan(plain.length);
    expect((await baseFontNames(bengali)).join(" ")).toContain("NotoSansBengali");
    expect((await baseFontNames(hindi)).join(" ")).toContain("NotoSansDevanagari");
  });

  it("draws an uploaded image via the asset resolver", async () => {
    const PNG =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const bytes = Uint8Array.from(atob(PNG), (char) => char.charCodeAt(0));
    const renderer = await createCertificateRenderer(await template(), 0, {
      assets: async (id) => (id === "asset-1" ? { bytes, format: "png" } : null),
    });
    const pdf = await renderer.render({
      elements: [
        {
          id: "img",
          type: "image",
          x: 100,
          y: 100,
          width: 120,
          height: 120,
          source: { kind: "static", value: "" },
          style: { ...STYLE, fontSize: 12 },
          assetId: "asset-1",
        },
      ],
      row: {},
      seq: 1,
      certId: "C3",
    });
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
    expect(new TextDecoder("latin1").decode(pdf)).toContain("/Subtype /Image");
  });
});
describe("Unicode punctuation and rupee sign", () => {
  const element = (text: string): CertificateElement => ({
    id: "u",
    type: "text",
    x: 40,
    y: 120,
    width: 480,
    height: 60,
    source: { kind: "static", value: text },
    style: { ...STYLE, fontSize: 24 },
  });

  for (const value of ["O’Brien", "র‍্যাচেল", "₹500", "“quoted” — dash –"]) {
    it("renders " + value, async () => {
      const renderer = await createCertificateRenderer(await template(), 0, { fonts: FONTS });
      const pdf = await renderer.render({
        elements: [element(value)],
        row: {},
        seq: 1,
        certId: "CERT-2026-0001-ABCDEFGH",
      });
      expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
      expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
      const fonts = (await baseFontNames(pdf)).join(" ");
      // Rupee/joiner runs fall back to Noto Sans; Bengali uses Noto Bengali.
      if (value.includes("₹") || value.includes("\u200d")) {
        expect(fonts).toMatch(/NotoSans/);
      }
      if (/[\u0980-\u09ff]/.test(value)) {
        expect(fonts).toContain("NotoSansBengali");
      }
    });
  }
});
