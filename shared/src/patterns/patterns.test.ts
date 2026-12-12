import { describe, expect, it } from "vitest";
import { parsePattern, PatternParseError, renderPattern } from "./index";

const baseContext = {
  row: { name: "Ada Lovelace" },
  seq: 42,
  certId: "cert_abc123",
  now: new Date(2026, 11, 12),
};

describe("parsePattern", () => {
  it("splits literals and known tokens", () => {
    expect(parsePattern("CERT-{YYYY}-{seq:4}")).toEqual([
      { type: "literal", value: "CERT-" },
      { type: "year" },
      { type: "literal", value: "-" },
      { type: "seq", pad: 4 },
    ]);
  });

  it("defaults seq padding to 4 and rand length to 8", () => {
    expect(parsePattern("{seq}")).toEqual([{ type: "seq", pad: 4 }]);
    expect(parsePattern("{rand}")).toEqual([{ type: "rand", length: 8 }]);
  });

  it("throws on unknown tokens", () => {
    expect(() => parsePattern("{nope}")).toThrow(PatternParseError);
    expect(() => parsePattern("{seq:0}")).toThrow(PatternParseError);
  });

  it("treats unmatched braces as literals", () => {
    expect(parsePattern("A { b")).toEqual([{ type: "literal", value: "A { b" }]);
  });
});

describe("renderPattern", () => {
  it("resolves sequence, year, month, column and cert id", () => {
    expect(
      renderPattern("CERT-{YYYY}-{MM}-{seq:4}-{col:name}-{cert_id}", baseContext),
    ).toBe("CERT-2026-12-0042-Ada Lovelace-cert_abc123");
  });

  it("pads the sequence number", () => {
    expect(renderPattern("{seq:2}", { ...baseContext, seq: 7 })).toBe("07");
    expect(renderPattern("{seq:2}", { ...baseContext, seq: 123 })).toBe("123");
  });

  it("uses the injected random generator", () => {
    const random = (length: number) => "X".repeat(length);
    expect(renderPattern("{rand:6}", { ...baseContext, random })).toBe("XXXXXX");
  });

  it("renders missing columns as empty strings", () => {
    expect(renderPattern("{col:missing}", baseContext)).toBe("");
  });

  it("is deterministic for a fixed context", () => {
    const first = renderPattern("{YYYY}-{seq:3}-{col:name}", baseContext);
    const second = renderPattern("{YYYY}-{seq:3}-{col:name}", baseContext);
    expect(first).toBe(second);
  });
});
