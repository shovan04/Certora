import { z } from "zod";

/** Recovery keys and session tokens are 32 random bytes, hex encoded. */
export const secretHexSchema = z.string().regex(/^[0-9a-f]{64}$/, "Invalid key");

export const restoreSchema = z.object({
  key: secretHexSchema,
});

export type RestoreDto = z.infer<typeof restoreSchema>;
