/** Canvas element types available in the editor (PRD F6). */
export type ElementType = "text" | "image" | "certId" | "qr";

/** Value sources for an element (TRD §5). */
export type ElementSource =
  | { kind: "column"; column: string }
  | { kind: "static"; value: string }
  | { kind: "pattern"; pattern: string }
  | { kind: "verifyLink" }
  | { kind: "random"; length: number };

export type TextAlign = "left" | "center" | "right";

export interface ElementStyle {
  /** Asset id of an uploaded TTF/OTF font. */
  fontId: string;
  /** Font size in PDF points. */
  size: number;
  /** CSS hex colour, e.g. #111827. */
  color: string;
  align: TextAlign;
  /** Shrink the font until the text fits the element box. */
  autoShrink: boolean;
}

/**
 * A placed element.
 *
 * Coordinates are PDF points in the *visual* page space, with a top-left origin.
 * Only `shared/renderer` converts to PDF's bottom-left origin (accounting for
 * page rotation and crop box) — see `shared/coordinates`.
 */
export interface Element {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  source: ElementSource;
  style?: ElementStyle;
}
