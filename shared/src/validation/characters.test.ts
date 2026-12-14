import { describe, expect, it } from "vitest";
import { describeUnsupportedCharacters, findUnsupportedCharacters } from "./characters";

describe("findUnsupportedCharacters", () => {
  it("accepts Latin, Bengali and Devanagari text", () => {
    const rows = [
      { name: "Ada Lovelace" },
      { name: "শিক্ষা কিরণ" },
      { name: "क्षितिज" },
      { name: "Rafiul শিক্ষা" },
    ];
    expect(findUnsupportedCharacters(rows)).toEqual([]);
  });

  it("accepts joiners, curly quotes, dashes and the rupee sign", () => {
    expect(findUnsupportedCharacters([{ name: "O’Brien — “quote” – ₹500" }])).toEqual([]);
    expect(findUnsupportedCharacters([{ name: "র‌্যাচেল" }])).toEqual([]);
  });

  it("reports the row and column for Arabic and emoji", () => {
    const rows = [{ name: "Ada" }, { name: "مرحبا" }, { name: "Emoji 🎓" }];
    const issues = findUnsupportedCharacters(rows);
    expect(issues).toHaveLength(2);
    expect(issues[0]).toMatchObject({ row: 2, column: "name" });
    expect(issues[0]?.characters).toContain("م");
    expect(issues[1]).toMatchObject({ row: 3, column: "name" });
    expect(describeUnsupportedCharacters(issues[1]!)).toContain("Row 3");
  });

  it("finds a bad cell at row 6 of 500", () => {
    const rows = Array.from({ length: 500 }, (_, index) =>
      index === 5 ? { name: "ب" } : { name: "Row " + (index + 1) },
    );
    const issues = findUnsupportedCharacters(rows);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ row: 6, column: "name" });
  });
});