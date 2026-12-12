import type { CertificateStatus } from "@certora/shared";

/** Domain view of a certificate row (camelCase, parsed JSON). */
export interface CertificateRecord {
  id: string;
  jobId: string;
  certId: string;
  seq: number;
  rowData: Record<string, string>;
  status: CertificateStatus;
  attempts: number;
  r2Key: string | null;
  error: string | null;
  revokedAt: Date | null;
  createdAt: Date;
}

/**
 * Persistence port for certificates. The Worker implementation is backed by
 * D1 through Prisma; tests can substitute an in-memory implementation.
 */
export interface CertificateRepository {
  findByCertId(certId: string): Promise<CertificateRecord | null>;
  listByJobId(jobId: string, limit: number, offset: number): Promise<CertificateRecord[]>;
  countByJobIdAndStatus(jobId: string, status: CertificateStatus): Promise<number>;
  /** Atomically claims a row for processing. Returns false when already claimed/done. */
  markProcessing(id: string): Promise<boolean>;
  markDone(id: string, r2Key: string): Promise<void>;
  /** Increments attempts and records the last error. */
  markFailed(id: string, error: string): Promise<number>;
}
