import type { DataRow } from "../types/certificate";

/** Raised when a pattern string contains an unknown or malformed token. */
export class PatternParseError extends Error {
  public readonly token: string;
  constructor(token: string) {
    super(`Unknown pattern token: {${token}}`);
    this.name = "PatternParseError";
    this.token = token;
  }
}

export type PatternToken =
  | { type: "literal"; value: string }
  | { type: "seq"; pad: number }
  | { type: "rand"; length: number }
  | { type: "year" }
  | { type: "month" }
  | { type: "column"; column: string }
  | { type: "certId" };

const TOKEN_PATTERN = /\{([^{}]*)\}/g;

/**
 * Parse a pattern such as `CERT-{YYYY}-{seq:4}` into tokens.
 * Unknown tokens fail loudly so bad designs are caught at save time.
 */
export function parsePattern(pattern: string): PatternToken[] {
  const tokens: PatternToken[] = [];
  let cursor = 0;

  for (const match of pattern.matchAll(TOKEN_PATTERN)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      tokens.push({ type: "literal", value: pattern.slice(cursor, start) });
    }

    const body = match[1] ?? "";
    tokens.push(parseToken(body));
    cursor = start + match[0].length;
  }

  if (cursor < pattern.length) {
    tokens.push({ type: "literal", value: pattern.slice(cursor) });
  }

  return tokens;
}

function parseToken(body: string): PatternToken {
  if (body === "YYYY") return { type: "year" };
  if (body === "MM") return { type: "month" };
  if (body === "cert_id") return { type: "certId" };

  const [head, argument] = body.split(":", 2);

  if (head === "seq") {
    const pad = argument === undefined ? 4 : parsePositiveInt(argument, body);
    return { type: "seq", pad };
  }

  if (head === "rand") {
    const length = argument === undefined ? 8 : parsePositiveInt(argument, body);
    return { type: "rand", length };
  }

  if (head === "col" && argument) {
    return { type: "column", column: argument };
  }

  throw new PatternParseError(body);
}

function parsePositiveInt(raw: string, token: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 64) {
    throw new PatternParseError(token);
  }
  return value;
}

export interface PatternContext {
  row: DataRow;
  /** 1-based sequence number, resolved once at job creation. */
  seq: number;
  certId: string;
  /** Injectable for deterministic tests. Defaults to crypto-backed randomness. */
  random?: (length: number) => string;
  /** Injectable for deterministic tests. */
  now?: Date;
}

/** Resolve parsed tokens. Pure: same context always yields the same string. */
export function resolvePattern(tokens: PatternToken[], context: PatternContext): string {
  const now = context.now ?? new Date();
  const random = context.random ?? defaultRandom;

  return tokens
    .map((token) => {
      switch (token.type) {
        case "literal":
          return token.value;
        case "seq":
          return String(context.seq).padStart(token.pad, "0");
        case "rand":
          return random(token.length);
        case "year":
          return String(now.getFullYear());
        case "month":
          return String(now.getMonth() + 1).padStart(2, "0");
        case "column":
          return context.row[token.column] ?? "";
        case "certId":
          return context.certId;
      }
    })
    .join("");
}

export function renderPattern(pattern: string, context: PatternContext): string {
  return resolvePattern(parsePattern(pattern), context);
}

function defaultRandom(length: number): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const byte of bytes) {
    out += alphabet[byte % alphabet.length];
  }
  return out;
}
