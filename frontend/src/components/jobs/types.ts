/** Jobs view models, mapped from GET /api/jobs. */

export type BatchStatus = "pending" | "processing" | "completed" | "attention" | "expired";
export type RowStatus = "generated" | "failed" | "pending";

export interface BatchRow {
  certId: string;
  name: string;
  status: RowStatus;
  error: string | null;
}

export interface Batch {
  id: string;
  name: string;
  createdAt: string;
  status: BatchStatus;
  total: number;
  done: number;
  failed: number;
  expiresAt: string;
  rows: BatchRow[];
}
