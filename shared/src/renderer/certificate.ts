// @pdf-lib/fontkit ships Babel-transpiled glyph shaping that expects the
// regenerator runtime global; without it Indic scripts throw on layout.
import "regenerator-runtime/runtime";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import qrcode from "qrcode-generator";
import { canvasToPdfRect, type PageGeometry, type PageRotation } from "../coordinates";
import { renderPattern } from "../patterns";
import type { CertificateElement } from "../schemas/job.schema";

/** Verification pages are served from the custom domain. */
export const VERIFY_BASE_URL = "https://certora.shovan04.in";

export type Script = "latin" | "bengali" | "devanagari";

export interface ScriptFonts {
  regular: Uint8Array;
  bold?: Uint8Array;
}

export interface RenderAsset {
  bytes: Uint8Array;
  format: "png" | "jpg";
}

export interface RendererOptions {
  /**
   * Static Noto TTF bytes. Without them Indic text falls back to the Latin
   * font, which cannot encode those scripts.
   */
  fonts?: Partial<Record<Script, ScriptFonts>>;
  /** Resolve an uploaded image; the caller must check ownership. */
  assets?: (assetId: string) => Promise<RenderAsset | null>;
}

export interface RenderInput {
  elements: CertificateElement[];
  row: Record<string, string>;
  seq: number;
  certId: string;
  now?: Date;
}

export interface CertificateRenderer {
  render(input: RenderInput): Promise<Uint8Array>;
}

/** Loads the template once and reuses it for every certificate in a batch. */
export async function createCertificateRenderer(
  templateBytes: Uint8Array,
  pageIndex: number,
  options: RendererOptions = {},
): Promise<CertificateRenderer> {
  const templateDoc = await PDFDocument.load(templateBytes, { updateMetadata: false });
  const pages = templateDoc.getPages();
  const sourcePage = pages[pageIndex] ?? pages[0];
  if (!sourcePage) throw new Error("Template has no pages");
  const sourceIndex = pages.indexOf(sourcePage);
  const geometry = pageGeometry(sourcePage);
  const assetCache = new Map<string, RenderAsset | null>();

  return {
    async render(input: RenderInput): Promise<Uint8Array> {
      const doc = await PDFDocument.create();
      doc.registerFontkit(fontkit);
      const [page] = await doc.copyPages(templateDoc, [sourceIndex]);
      if (!page) throw new Error("Could not copy the template page");
      doc.addPage(page);

      const fonts = new FontBook(doc, options.fonts);
      const images = new Map<string, PDFImage | null>();

      for (const element of input.elements) {
        if (element.type === "image") {
          await drawImage(page, element, geometry, options, assetCache, images, doc);
          continue;
        }
        await drawText(page, element, input, geometry, fonts);
      }

      return doc.save();
    },
  };
}

function pageGeometry(page: PDFPage): PageGeometry {
  const size = page.getSize();
  const crop = page.getCropBox();
  const rotation = (((page.getRotation().angle % 360) + 360) % 360) as number;
  return {
    width: size.width,
    height: size.height,
    rotation: (rotation === 90 || rotation === 180 || rotation === 270 ? rotation : 0) as PageRotation,
    cropBox: { x: crop.x, y: crop.y, width: crop.width, height: crop.height },
  };
}

/* ---------- fonts ---------- */

const ZERO_WIDTH_JOINERS = new Set([0x200c, 0x200d]);

/** CP1252 characters pdf-lib's WinAnsi encoder accepts (verified). */
const WINANSI_EXTRAS = new Set([0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d]);

function isWinAnsiSafe(char: string): boolean {
  const cp = char.codePointAt(0) ?? 0;
  return (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) || WINANSI_EXTRAS.has(cp);
}

/** True when a Latin run needs the embedded Unicode font (e.g. the rupee sign). */
function needsUnicodeLatin(text: string): boolean {
  for (const char of text) {
    if (!isWinAnsiSafe(char)) return true;
  }
  return false;
}

function scriptOf(char: string): Script {
  const cp = char.codePointAt(0) ?? 0;
  if (cp >= 0x0980 && cp <= 0x09ff) return "bengali";
  if (cp >= 0x0900 && cp <= 0x097f) return "devanagari";
  return "latin";
}

interface Run {
  text: string;
  script: Script;
}

interface ResolvedRun {
  text: string;
  font: PDFFont;
}

function splitScripts(text: string): Run[] {
  const runs: Run[] = [];
  for (const char of text) {
    const cp = char.codePointAt(0) ?? 0;
    const last = runs[runs.length - 1];
    // ZWJ/ZWNJ are part of the cluster they sit in (e.g. Bengali reph forms),
    // so they never start a new Latin run.
    if (ZERO_WIDTH_JOINERS.has(cp) && last) {
      last.text += char;
      continue;
    }
    const script = scriptOf(char);
    if (last && last.script === script) last.text += char;
    else runs.push({ text: char, script });
  }
  return runs;
}

function standardFontFor(family: string, bold: boolean): StandardFonts {
  const name = family.toLowerCase();
  if (name.includes("courier") || name.includes("mono")) {
    return bold ? StandardFonts.CourierBold : StandardFonts.Courier;
  }
  if (name.includes("times") || name.includes("georgia") || name.includes("garamond")) {
    return bold ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman;
  }
  return bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica;
}

class FontBook {
  private readonly cache = new Map<string, Promise<PDFFont>>();

  constructor(
    private readonly doc: PDFDocument,
    private readonly options: RendererOptions["fonts"],
  ) {}

  async get(script: Script, family: string, bold: boolean, unicodeLatin = false): Promise<PDFFont> {
    const key =
      script === "latin"
        ? "latin|" + family + "|" + bold + "|" + unicodeLatin
        : script + "|" + bold;
    const existing = this.cache.get(key);
    if (existing) return existing;
    const promise = this.embed(script, family, bold, unicodeLatin);
    this.cache.set(key, promise);
    return promise;
  }

  private async embed(script: Script, family: string, bold: boolean, unicodeLatin: boolean): Promise<PDFFont> {
    const configured = this.options?.[script];
    if (script === "latin" && !unicodeLatin) {
      return this.doc.embedFont(standardFontFor(family, bold));
    }
    const bytes = bold ? (configured?.bold ?? configured?.regular) : configured?.regular;
    if (!bytes) {
      // Missing Noto font: fall back rather than failing the whole batch.
      return this.doc.embedFont(standardFontFor(family, bold));
    }
    try {
      return await this.doc.embedFont(bytes, { subset: true });
    } catch {
      // Some fonts refuse subsetting; embed the full font instead.
      return this.doc.embedFont(bytes, { subset: false });
    }
  }
}

/* ---------- text ---------- */

async function resolveRuns(
  value: string,
  fonts: FontBook,
  family: string,
  bold: boolean,
): Promise<ResolvedRun[]> {
  const runs = splitScripts(value);
  const resolved: ResolvedRun[] = [];
  for (const run of runs) {
    const unicodeLatin = run.script === "latin" && needsUnicodeLatin(run.text);
    resolved.push({
      text: run.text,
      font: await fonts.get(run.script, family, bold, unicodeLatin),
    });
  }
  return resolved;
}

async function drawText(
  page: PDFPage,
  element: CertificateElement,
  input: RenderInput,
  geometry: PageGeometry,
  fonts: FontBook,
): Promise<void> {
  const rect = canvasToPdfRect(
    { x: element.x, y: element.y, width: element.width, height: element.height },
    geometry,
  );
  const value = element.type === "certId" ? input.certId : resolveValue(element, input);
  if (!value) return;

  const bold = element.style.fontWeight === "bold" || element.style.fontWeight === "600";
  const runs = await resolveRuns(value, fonts, element.style.fontFamily, bold);
  const layout = layoutValue(runs, rect.width, rect.height, element.style);
  const colour = hexToRgb(element.style.color);

  layout.lines.forEach((line, index) => {
    const lineWidth = measureLine(line, layout.size);
    let cursor =
      element.style.align === "center"
        ? rect.x + (rect.width - lineWidth) / 2
        : element.style.align === "right"
          ? rect.x + rect.width - lineWidth
          : rect.x;
    const y = rect.y + rect.height - layout.size - index * layout.lineHeight;

    for (const run of line) {
      page.drawText(run.text, { x: cursor, y, size: layout.size, font: run.font, color: colour });
      cursor += run.font.widthOfTextAtSize(run.text, layout.size);
    }
  });
}

interface TextLayout {
  lines: ResolvedRun[][];
  size: number;
  lineHeight: number;
}

function layoutValue(
  runs: ResolvedRun[],
  maxWidth: number,
  maxHeight: number,
  style: CertificateElement["style"],
): TextLayout {
  const ratio = 1.2;
  let size = style.fontSize;
  let lines = wrapRuns(runs, size, maxWidth);

  if (style.autoShrink) {
    while (size > 5 && lines.length * size * ratio > maxHeight) {
      size -= 1;
      lines = wrapRuns(runs, size, maxWidth);
    }
  }

  return { lines, size, lineHeight: size * ratio };
}

function wordRuns(runs: ResolvedRun[]): ResolvedRun[][] {
  const words: ResolvedRun[][] = [];
  let current: ResolvedRun[] = [];
  for (const run of runs) {
    for (const part of run.text.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        if (current.length) {
          words.push(current);
          current = [];
        }
        continue;
      }
      current.push({ text: part, font: run.font });
    }
  }
  if (current.length) words.push(current);
  return words;
}

function spaceWidth(runs: ResolvedRun[], size: number): number {
  const font = runs[0]?.font;
  return font ? font.widthOfTextAtSize(" ", size) : size * 0.3;
}

function measureLine(line: ResolvedRun[], size: number): number {
  return line.reduce((total, run) => total + run.font.widthOfTextAtSize(run.text, size), 0);
}

function wrapRuns(
  runs: ResolvedRun[],
  size: number,
  maxWidth: number,
): ResolvedRun[][] {
  const space = spaceWidth(runs, size);
  const lines: ResolvedRun[][] = [];
  let line: ResolvedRun[] = [];
  let width = 0;

  for (const word of wordRuns(runs)) {
    const wordWidth = measureLine(word, size);
    const needed = line.length > 0 ? wordWidth + space : wordWidth;
    if (line.length > 0 && width + needed > maxWidth) {
      lines.push(line);
      line = [];
      width = 0;
    }
    if (line.length > 0) {
      const firstFont = line[0]!.font;
      line.push({ text: " ", font: firstFont });
      width += space;
    }
    line.push(...word);
    width += wordWidth;
  }

  if (line.length > 0) lines.push(line);
  return lines.length > 0 ? lines : [[]];
}

function resolveValue(element: CertificateElement, input: RenderInput): string {
  const source = element.source;
  switch (source.kind) {
    case "column":
      return input.row[source.column] ?? "";
    case "static":
      return source.value;
    case "pattern":
      try {
        return renderPattern(source.pattern, {
          row: input.row,
          seq: input.seq,
          certId: input.certId,
          now: input.now ?? new Date(),
          random: (length) => seededRandom(input.certId + "-" + input.seq, length),
        });
      } catch {
        return source.pattern;
      }
    case "verifyLink":
      return VERIFY_BASE_URL + "/verify/" + encodeURIComponent(input.certId);
    case "random":
      return seededRandom(input.certId + "-" + input.seq + "-" + element.id, source.length);
  }
}

/* ---------- images ---------- */

async function drawImage(
  page: PDFPage,
  element: CertificateElement,
  geometry: PageGeometry,
  options: RendererOptions,
  cache: Map<string, RenderAsset | null>,
  images: Map<string, PDFImage | null>,
  doc: PDFDocument,
): Promise<void> {
  const assetId = element.assetId;
  if (!assetId) return;

  let asset = cache.get(assetId);
  if (asset === undefined) {
    asset = options.assets ? await options.assets(assetId) : null;
    cache.set(assetId, asset);
  }
  if (!asset) return;

  try {
    let image = images.get(assetId);
    if (image === undefined) {
      image = asset.format === "png" ? await doc.embedPng(asset.bytes) : await doc.embedJpg(asset.bytes);
      images.set(assetId, image);
    }
    if (!image) return;

    const rect = canvasToPdfRect(
      { x: element.x, y: element.y, width: element.width, height: element.height },
      geometry,
    );
    const scale = Math.min(rect.width / image.width, rect.height / image.height);
    const width = image.width * scale;
    const height = image.height * scale;

    page.drawImage(image, {
      x: rect.x + (rect.width - width) / 2,
      y: rect.y + (rect.height - height) / 2,
      width,
      height,
    });
  } catch {
    // A broken image must not fail the entire certificate row.
  }
}

/* ---------- QR ---------- */

function drawQr(
  page: PDFPage,
  rect: { x: number; y: number; width: number; height: number },
  value: string,
): void {
  const qr = qrcode(0, "M");
  qr.addData(value);
  qr.make();
  const count = qr.getModuleCount();
  const side = Math.min(rect.width, rect.height);
  const module = side / count;
  const originX = rect.x + (rect.width - side) / 2;
  const originY = rect.y + (rect.height - side) / 2;
  const black = rgb(0.09, 0.12, 0.2);

  page.drawRectangle({ x: originX, y: originY, width: side, height: side, color: rgb(1, 1, 1) });

  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!qr.isDark(row, col)) continue;
      page.drawRectangle({
        x: originX + col * module,
        y: originY + (count - 1 - row) * module,
        width: module,
        height: module,
        color: black,
      });
    }
  }
}

/* ---------- helpers ---------- */

function hexToRgb(hex: string) {
  const clean = hex.replace("#", "");
  const value = parseInt(clean, 16);
  return rgb(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
}

function seededRandom(seed: string, length: number): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let state = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    state ^= seed.charCodeAt(i);
    state = Math.imul(state, 16777619);
  }
  let output = "";
  for (let i = 0; i < length; i += 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    output += alphabet[Math.abs(state) % alphabet.length];
  }
  return output;
}