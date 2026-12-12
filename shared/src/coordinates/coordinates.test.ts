import { describe, expect, it } from "vitest";
import {
  canvasToPdfRect,
  pdfToCanvasRect,
  roundTripCanvasRect,
  visualPageSize,
  type PageGeometry,
} from "./index";

const a4: PageGeometry = {
  width: 595.28,
  height: 841.89,
  rotation: 0,
  cropBox: { x: 0, y: 0, width: 595.28, height: 841.89 },
};

const rect = { x: 50, y: 100, width: 200, height: 40 };

describe("canvasToPdfRect", () => {
  it("flips the y axis for an unrotated page", () => {
    expect(canvasToPdfRect(rect, a4)).toEqual({
      x: 50,
      y: 841.89 - 100 - 40,
      width: 200,
      height: 40,
    });
  });

  it("accounts for a non-zero crop box origin", () => {
    const cropped: PageGeometry = {
      ...a4,
      cropBox: { x: 10, y: 20, width: 575.28, height: 801.89 },
    };
    expect(canvasToPdfRect(rect, cropped)).toEqual({
      x: 60,
      y: 20 + 801.89 - 100 - 40,
      width: 200,
      height: 40,
    });
  });

  it("swaps width and height for quarter-turned pages", () => {
    const land = visualPageSize({ ...a4, rotation: 90 });
    expect(land).toEqual({ width: 841.89, height: 595.28 });

    const converted = canvasToPdfRect(rect, { ...a4, rotation: 90 });
    expect(converted).toEqual({
      x: 100,
      y: 50,
      width: 40,
      height: 200,
    });
  });
});

describe("round trips", () => {
  for (const rotation of [0, 90, 180, 270] as const) {
    it(`preserves the rectangle at rotation ${rotation}`, () => {
      const geometry: PageGeometry = { ...a4, rotation };
      expect(roundTripCanvasRect(rect, geometry)).toEqual(rect);
    });
  }

  it("inverts crop boxes with an origin offset", () => {
    const geometry: PageGeometry = {
      ...a4,
      rotation: 270,
      cropBox: { x: 12, y: 34, width: 500, height: 700 },
    };
    const pdfRect = canvasToPdfRect(rect, geometry);
    expect(pdfToCanvasRect(pdfRect, geometry)).toEqual(rect);
  });
});
