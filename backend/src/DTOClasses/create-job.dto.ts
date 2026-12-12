import { z } from "zod";
import { dataRowsSchema } from "@certora/shared";
import { LIMITS } from "../constants";

/** POST /api/jobs — snapshot the design, then generate one certificate per row. */
export const createJobSchema = z.object({
  designId: z.string().min(1).max(64),
  rows: dataRowsSchema.max(LIMITS.maxRowsPerBatch),
});

export type CreateJobDto = z.infer<typeof createJobSchema>;
