import type { ElementSource, ElementType, TextAlign } from "@certora/shared";
import { renderPattern } from "@certora/shared";

export interface Template {
  id: string;
  page: number;
  width: number;
  height: number;
  rotation: number;
  pageCount: number;
}

export interface EditorStyle {
  fontFamily: string;
  fontSize: number;
  fontWeight: "normal" | "500" | "600" | "bold";
  color: string;
  align: TextAlign;
  autoShrink: boolean;
}

export interface EditorElement {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  name: string;
  source: ElementSource;
  style: EditorStyle;
  locked: boolean;
  hidden: boolean;
  /**
   * Editor-only source mode. "fixed" and "link" both store a static value,
   * but the inspector offers a custom link for QR codes separately.
   */
  sourceMode?: "fixed" | "link";
  assetId?: string;
  previewUrl?: string;
}

export interface DataSet {
  columns: string[];
  rows: Record<string, string>[];
  fileName: string | null;
  rowIndex: number;
}

export const EMPTY_DATA: DataSet = {
  columns: [],
  rows: [],
  fileName: null,
  rowIndex: 0,
};

export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 3;
export const ZOOM_STEP = 0.1;
export const ELEMENT_DRAG_TYPE = "application/x-certora-element";
export const LAYER_DRAG_TYPE = "application/x-certora-layer";

export const FONT_OPTIONS = [
  "Helvetica",
  "Arial",
  "Times New Roman",
  "Georgia",
  "Garamond",
  "Courier New",
  "Verdana",
  "Inter",
];

export const DEFAULT_STYLE: EditorStyle = {
  fontFamily: "Helvetica",
  fontSize: 18,
  fontWeight: "normal",
  color: "#171f33",
  align: "left",
  autoShrink: true,
};

const TYPE_LABEL: Record<ElementType, string> = {
  text: "Text",
  image: "Image",
  certId: "Certificate ID",
  qr: "QR code",
};

const TYPE_SIZE: Record<ElementType, { width: number; height: number }> = {
  text: { width: 260, height: 36 },
  image: { width: 120, height: 120 },
  certId: { width: 220, height: 28 },
  qr: { width: 96, height: 96 },
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function typeLabel(type: ElementType): string {
  return TYPE_LABEL[type];
}

export function elementSize(type: ElementType): { width: number; height: number } {
  return { ...TYPE_SIZE[type] };
}

export function defaultSource(type: ElementType, columns: string[]): ElementSource {
  if (type === "certId") {
    return { kind: "pattern", pattern: "CERT-{YYYY}-{seq:4}" };
  }
  if (type === "qr") {
    return { kind: "verifyLink" };
  }
  if (type === "image") {
    const column = columns.find((name) => /(photo|image|picture|avatar)/i.test(name));
    return column ? { kind: "column", column } : { kind: "static", value: "" };
  }
  const column = columns.find((name) => /^(name|recipient|full.?name)$/i.test(name))
    ?? columns[0];
  return column ? { kind: "column", column } : { kind: "static", value: "Your text here" };
}

export function createElement(
  type: ElementType,
  pageWidth: number,
  pageHeight: number,
  index: number,
  columns: string[] = [],
): EditorElement {
  const size = TYPE_SIZE[type];
  const offset = (index % 8) * 14;
  const x = clamp(
    pageWidth / 2 - size.width / 2 + offset,
    12,
    Math.max(12, pageWidth - size.width - 12),
  );
  const y = clamp(
    pageHeight * 0.36 + offset,
    12,
    Math.max(12, pageHeight - size.height - 12),
  );

  return {
    id: `elem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    x: Math.round(x),
    y: Math.round(y),
    width: size.width,
    height: size.height,
    name: TYPE_LABEL[type],
    source: defaultSource(type, columns),
    style: {
      ...DEFAULT_STYLE,
      fontSize: type === "certId" ? 14 : type === "qr" ? 12 : 18,
    },
    locked: false,
    hidden: false,
  };
}

export function uniqueName(base: string, elements: EditorElement[]): string {
  if (!elements.some((element) => element.name === base)) return base;
  let number = 2;
  while (elements.some((element) => element.name === `${base} ${number}`)) {
    number += 1;
  }
  return `${base} ${number}`;
}

export function sourceKindLabel(source: ElementSource): string {
  switch (source.kind) {
    case "column":
      return `Column · ${source.column}`;
    case "static":
      return "Fixed value";
    case "pattern":
      return "Pattern";
    case "verifyLink":
      return "Verification link";
    case "random":
      return "Random value";
  }
}

export function certIdFor(
  row: Record<string, string>,
  rowIndex: number,
  now = new Date(),
): string {
  const fromData = row.cert_id ?? row.certificate_id ?? row.id;
  if (fromData) return fromData;
  return renderPattern("CERT-{YYYY}-{seq:4}", {
    row,
    seq: rowIndex + 1,
    certId: "",
    now,
    random: (length) => seededRandom(`cert-${rowIndex}`, length),
  });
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

export function resolveSource(
  element: EditorElement,
  data: DataSet,
  rowIndex = data.rowIndex,
): string {
  const row = data.rows[rowIndex] ?? {};
  const now = new Date();
  const certId = certIdFor(row, rowIndex, now);
  const source = element.source;

  switch (source.kind) {
    case "column":
      return row[source.column] ?? `{${source.column}}`;
    case "static":
      return source.value;
    case "pattern":
      try {
        return renderPattern(source.pattern, {
          row,
          seq: rowIndex + 1,
          certId,
          now,
          random: (length) => seededRandom(`${element.id}-${rowIndex}`, length),
        });
      } catch {
        return source.pattern;
      }
    case "verifyLink":
      return `https://certora.shovan04.in/verify/${encodeURIComponent(certId || "CERT-0000")}`;
    case "random":
      return seededRandom(`${element.id}-${rowIndex}`, source.length);
  }
}

export function resolveCertId(element: EditorElement, data: DataSet): string {
  const row = data.rows[data.rowIndex] ?? {};
  return certIdFor(row, data.rowIndex);
}

/** A deterministic, QR-looking module grid used for the canvas preview. */
export function qrMatrix(value: string, modules = 21): boolean[][] {
  const grid: boolean[][] = Array.from({ length: modules }, () =>
    Array.from({ length: modules }, () => false),
  );

  let state = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    state ^= value.charCodeAt(i);
    state = Math.imul(state, 16777619);
  }

  const finder = (startX: number, startY: number) => {
    for (let y = 0; y < 7; y += 1) {
      for (let x = 0; x < 7; x += 1) {
        const border = x === 0 || y === 0 || x === 6 || y === 6;
        const centre = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        grid[startY + y]![startX + x] = border || centre;
      }
    }
  };

  finder(0, 0);
  finder(modules - 7, 0);
  finder(0, modules - 7);

  for (let i = 8; i < modules - 8; i += 1) {
    grid[6]![i] = i % 2 === 0;
    grid[i]![6] = i % 2 === 0;
  }

  for (let y = 0; y < modules; y += 1) {
    for (let x = 0; x < modules; x += 1) {
      const inFinder =
        (x < 8 && y < 8) ||
        (x >= modules - 8 && y < 8) ||
        (x < 8 && y >= modules - 8);
      if (inFinder || x === 6 || y === 6) continue;
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      grid[y]![x] = Math.abs(state) % 100 < 46;
    }
  }

  return grid;
}

export interface SnapResult {
  x: number;
  y: number;
  guideX: number | null;
  guideY: number | null;
}

/**
 * Snap an element's edges or centre to the page edges/centre and to the
 * edges/centres of the other elements. Positions stay in PDF points.
 */
export function snapPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  pageWidth: number,
  pageHeight: number,
  elements: EditorElement[],
  threshold: number,
): SnapResult {
  const xTargets = [0, pageWidth / 2, pageWidth];
  const yTargets = [0, pageHeight / 2, pageHeight];

  for (const element of elements) {
    if (element.hidden) continue;
    xTargets.push(element.x, element.x + element.width / 2, element.x + element.width);
    yTargets.push(element.y, element.y + element.height / 2, element.y + element.height);
  }

  const xAnchors = [x, x + width / 2, x + width];
  const yAnchors = [y, y + height / 2, y + height];

  let bestX: { delta: number; target: number } | null = null;
  for (const anchor of xAnchors) {
    for (const target of xTargets) {
      const delta = target - anchor;
      if (Math.abs(delta) <= threshold && (!bestX || Math.abs(delta) < Math.abs(bestX.delta))) {
        bestX = { delta, target };
      }
    }
  }

  let bestY: { delta: number; target: number } | null = null;
  for (const anchor of yAnchors) {
    for (const target of yTargets) {
      const delta = target - anchor;
      if (Math.abs(delta) <= threshold && (!bestY || Math.abs(delta) < Math.abs(bestY.delta))) {
        bestY = { delta, target };
      }
    }
  }

  return {
    x: x + (bestX?.delta ?? 0),
    y: y + (bestY?.delta ?? 0),
    guideX: bestX?.target ?? null,
    guideY: bestY?.target ?? null,
  };
}

let measureContext: CanvasRenderingContext2D | null | undefined;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (measureContext === undefined) {
    measureContext = typeof document === "undefined"
      ? null
      : document.createElement("canvas").getContext("2d");
  }
  return measureContext;
}

export function fitFontSize(
  text: string,
  style: EditorStyle,
  maxWidth: number,
  maxHeight: number,
): number {
  if (!style.autoShrink) return style.fontSize;
  const context = getMeasureContext();
  if (!context || maxWidth <= 0 || maxHeight <= 0) return style.fontSize;

  const family = style.fontFamily.includes(" ") ? `"${style.fontFamily}"` : style.fontFamily;
  let size = style.fontSize;

  while (size > 6) {
    context.font = `${style.fontWeight === "normal" ? "" : style.fontWeight} ${size}px ${family}`;
    const lines = wrapLines(context, text, maxWidth);
    if (lines.length * size * 1.22 <= maxHeight) return size;
    size -= 1;
  }

  return 6;
}

function wrapLines(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    if (!paragraph) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && context.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }

  return lines;
}
