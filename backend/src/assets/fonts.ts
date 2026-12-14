import type { ScriptFonts } from "@certora/shared";
import bengaliRegular from "../../assets/fonts/NotoSansBengali-Regular.ttf";
import bengaliBold from "../../assets/fonts/NotoSansBengali-Bold.ttf";
import devanagariRegular from "../../assets/fonts/NotoSansDevanagari-Regular.ttf";
import devanagariBold from "../../assets/fonts/NotoSansDevanagari-Bold.ttf";
import latinRegular from "../../assets/fonts/NotoSans-Regular.ttf";
import latinBold from "../../assets/fonts/NotoSans-Bold.ttf";

/**
 * Static Noto fonts bundled as binary modules (see wrangler.jsonc rules).
 * Latin uses Noto Sans only when WinAnsi cannot encode a character (₹, joiners).
 */
export const SCRIPT_FONTS: Record<"latin" | "bengali" | "devanagari", ScriptFonts> = {
  latin: {
    regular: new Uint8Array(latinRegular),
    bold: new Uint8Array(latinBold),
  },
  bengali: {
    regular: new Uint8Array(bengaliRegular),
    bold: new Uint8Array(bengaliBold),
  },
  devanagari: {
    regular: new Uint8Array(devanagariRegular),
    bold: new Uint8Array(devanagariBold),
  },
};
