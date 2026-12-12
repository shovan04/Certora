import { z } from "zod";
import { elementListSchema } from "@certora/shared";
import { LIMITS } from "../constants";

/** POST /api/designs and PUT /api/designs/:id. */
export const saveDesignSchema = z.object({
  templateId: z.string().min(1).max(64).optional(),
  elements: elementListSchema.max(LIMITS.maxDesignElements),
});

export type SaveDesignDto = z.infer<typeof saveDesignSchema>;
