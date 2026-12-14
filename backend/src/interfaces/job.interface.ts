/** Job view models returned by GET /api/jobs. */

export type JobListStatus = "pending" | "processing" | "completed" | "attention" | "expired";

export interface JobSummary {
  id: string;
  name: string;
  createdAt: string;
  status: JobListStatus;
  total: number;
  done: number;
  failed: number;
  expiresAt: string;
}

export type JobRowStatus = "generated" | "failed" | "pending";

export interface JobRow {
  certId: string;
  name: string;
  status: JobRowStatus;
  error: string | null;
}

export interface JobDetail extends JobSummary {
  rows: JobRow[];
}
