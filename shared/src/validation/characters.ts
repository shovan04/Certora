/**
 * The PDF renderer uses Helvetica/WinAnsi for Latin text (with the embedded
 * Noto Sans fallback for characters WinAnsi cannot encode, such as the rupee
 * sign) and Noto Bengali/Devanagari for Indic text. Anything outside those
 * ranges cannot be drawn, so it is rejected at job creation instead.
 */
const ALLOWED_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x09, 0x0a], // tab, newline
  [0x0d, 0x0d], // carriage return
  [0x20, 0x7e], // printable ASCII
  [0xa0, 0xff], // Latin-1 (WinAnsi)
  [0x0900, 0x097f], // Devanagari
  [0x0980, 0x09ff], // Bengali
  [0x200c, 0x200d], // ZWNJ / ZWJ (Indic cluster control)
  [0x2013, 0x2014], // en / em dash (WinAnsi)
  [0x2018, 0x2019], // curly single quotes (WinAnsi)
  [0x201c, 0x201d], // curly double quotes (WinAnsi)
  [0x20b9, 0x20b9], // Indian rupee sign (Noto Sans)
];

export interface UnsupportedCharacterIssue {
  /** 1-based data row number. */
  row: number;
  column: string;
  /** Distinct unsupported characters, capped for a readable error. */
  characters: string[];
}

function isAllowed(codePoint: number): boolean {
  return ALLOWED_RANGES.some(([start, end]) => codePoint >= start && codePoint <= end);
}

/** Returns the rows/columns that contain characters the renderer cannot draw. */
export function findUnsupportedCharacters(
  rows: Record<string, string>[],
  columns?: string[],
): UnsupportedCharacterIssue[] {
  const issues: UnsupportedCharacterIssue[] = [];
  rows.forEach((row, index) => {
    const keys = columns ?? Object.keys(row);
    for (const column of keys) {
      const value = row[column];
      if (typeof value !== "string" || value.length === 0) continue;
      const bad = new Set<string>();
      for (const char of value) {
        if (!isAllowed(char.codePointAt(0) ?? 0)) bad.add(char);
      }
      if (bad.size > 0) {
        issues.push({
          row: index + 1,
          column,
          characters: Array.from(bad).slice(0, 5),
        });
      }
    }
  });
  return issues;
}

/** Human-readable message used by the API and the editor banner. */
export function describeUnsupportedCharacters(issue: UnsupportedCharacterIssue): string {
  const chars = issue.characters.map((char) => '"' + char + '"').join(", ");
  return (
    "Row " +
    issue.row +
    ', column "' +
    issue.column +
    '" contains unsupported characters: ' +
    chars +
    ". Only Latin, Bengali and Devanagari text is supported."
  );
}