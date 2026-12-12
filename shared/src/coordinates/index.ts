/**
 * Coordinate conversion between the editor canvas and the PDF page.
 *
 * Canvas: PDF points, top-left origin, visual (post-rotation) page space.
 * PDF:    PDF points, bottom-left origin, unrotated page space (what pdf-lib draws in).
 *
 * The renderer is the only place these conversions are applied.
 */

export type PageRotation = 0 | 90 | 180 | 270;

export interface PageBox {
  /** Crop box origin (unrotated PDF space). */
  x: number;
  y: number;
  /** Unrotated crop box size in points. */
  width: number;
  height: number;
}

export interface PageGeometry {
  width: number;
  height: number;
  rotation: PageRotation;
  cropBox: PageBox;
}

/** Axis-aligned rectangle in canvas space (top-left origin). */
export interface CanvasRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Axis-aligned rectangle in unrotated PDF space (bottom-left origin). */
export interface PdfRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function visualPageSize(geometry: PageGeometry): { width: number; height: number } {
  const { cropBox, rotation } = geometry;
  return rotation === 90 || rotation === 270
    ? { width: cropBox.height, height: cropBox.width }
    : { width: cropBox.width, height: cropBox.height };
}

/**
 * Convert a canvas rectangle to the equivalent unrotated PDF rectangle.
 * Handles /Rotate 0, 90, 180 and 270 (viewer clockwise rotation).
 */
export function canvasToPdfRect(rect: CanvasRect, geometry: PageGeometry): PdfRect {
  const { cropBox: box, rotation } = geometry;

  switch (rotation) {
    case 0:
      return {
        x: box.x + rect.x,
        y: box.y + box.height - rect.y - rect.height,
        width: rect.width,
        height: rect.height,
      };
    case 90:
      return {
        x: box.x + rect.y,
        y: box.y + rect.x,
        width: rect.height,
        height: rect.width,
      };
    case 180:
      return {
        x: box.x + box.width - rect.x - rect.width,
        y: box.y + rect.y,
        width: rect.width,
        height: rect.height,
      };
    case 270:
      return {
        x: box.x + box.width - rect.y - rect.height,
        y: box.y + box.height - rect.x - rect.width,
        width: rect.height,
        height: rect.width,
      };
  }
}

/** Inverse of {@link canvasToPdfRect}; used by guides and tests. */
export function pdfToCanvasRect(rect: PdfRect, geometry: PageGeometry): CanvasRect {
  const { cropBox: box, rotation } = geometry;

  switch (rotation) {
    case 0:
      return {
        x: rect.x - box.x,
        y: box.height - (rect.y - box.y) - rect.height,
        width: rect.width,
        height: rect.height,
      };
    case 90:
      return {
        x: rect.y - box.y,
        y: rect.x - box.x,
        width: rect.height,
        height: rect.width,
      };
    case 180:
      return {
        x: box.width - (rect.x - box.x) - rect.width,
        y: rect.y - box.y,
        width: rect.width,
        height: rect.height,
      };
    case 270:
      return {
        x: box.height - (rect.y - box.y) - rect.height,
        y: box.width - (rect.x - box.x) - rect.width,
        width: rect.height,
        height: rect.width,
      };
  }
}

/** Round-trip helper for rendering maths in tests. */
export function roundTripCanvasRect(rect: CanvasRect, geometry: PageGeometry): CanvasRect {
  return pdfToCanvasRect(canvasToPdfRect(rect, geometry), geometry);
}
