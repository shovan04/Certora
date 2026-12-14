import { nanoid } from "nanoid";

/** Database primary key. */
export function newId(): string {
  return nanoid(21);
}

/**
 * 32-character alphabet without 0, O, 1, I so certificates read cleanly when
 * typed by hand. Avoids '-' and '_' inside the random block.
 */
const READABLE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** Human-readable random code (crypto-strength, unbiased by modulo rejection). */
export function readableCode(length = 8): string {
  let out = "";
  while (out.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length * 2));
    for (const byte of bytes) {
      if (out.length >= length) break;
      // 256 % 32 === 0, so the modulo is unbiased for a 32-symbol alphabet.
      out += READABLE_ALPHABET[byte % READABLE_ALPHABET.length];
    }
  }
  return out;
}

/**
 * Public certificate identifier used in verification URLs and QR codes.
 * Format: CERT-<year>-<seq>-<8 readable chars>, e.g. CERT-2026-0042-K7PQR3MZ
 */
export function newCertificateId(seq: number, year: number): string {
  return "CERT-" + year + "-" + String(seq).padStart(4, "0") + "-" + readableCode(8);
}

/** R2-safe object key segment. */
export function safeKeySegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_");
}
