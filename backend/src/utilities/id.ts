import { nanoid } from "nanoid";

/** Database primary key. */
export function newId(): string {
  return nanoid(21);
}

/**
 * Public certificate identifier used in verification URLs and QR codes.
 * The prefix makes it recognisable outside the app.
 */
export function newCertificateId(): string {
  return `cert_${nanoid(16)}`;
}

/** R2-safe object key segment. */
export function safeKeySegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_");
}
