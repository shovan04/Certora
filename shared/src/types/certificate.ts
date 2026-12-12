/** Lifecycle of a single certificate within a generation job. */
export type CertificateStatus = "pending" | "processing" | "done" | "failed";

/** Lifecycle of a generation job. Derived from certificate statuses, never stored as a counter. */
export type JobStatus = "pending" | "processing" | "completed" | "failed";

/** One spreadsheet row after parsing, keyed by column header. */
export type DataRow = Record<string, string>;

/** Aggregated job progress, counted from `certificates.status`. */
export interface JobProgress {
  total: number;
  pending: number;
  processing: number;
  done: number;
  failed: number;
}

/** Public verification payload, safe to show on /verify/:certId. */
export interface VerificationRecord {
  certId: string;
  jobId: string;
  recipientName: string | null;
  issuedAt: string;
  revoked: boolean;
}
