import { z } from "zod";

/** A parsed spreadsheet row: string values keyed by column header. */
export const dataRowSchema = z.record(
  z.string().min(1).max(200),
  z.string().max(10_000),
);

export const dataRowsSchema = z.array(dataRowSchema).min(1).max(2_000);
