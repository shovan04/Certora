import type { Certificate } from "../generated/prisma/client";
import type { CertificateStatus } from "@certora/shared";
import type { CertificateRecord } from "../interfaces/certificate.interface";

const STATUSES: readonly CertificateStatus[] = ["pending", "processing", "done", "failed"];

/** Narrow the string column to the domain union; unknown values fail loudly. */
function toStatus(value: string): CertificateStatus {
  const status = STATUSES.find((candidate) => candidate === value);
  if (!status) throw new Error(`Unknown certificate status: ${value}`);
  return status;
}

function parseRowData(value: string): Record<string, string> {
  const parsed: unknown = JSON.parse(value);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Certificate row_data is not an object");
  }
  return Object.fromEntries(
    Object.entries(parsed).map(([key, entry]) => [key, String(entry)]),
  );
}

export function toCertificateRecord(row: Certificate): CertificateRecord {
  return {
    id: row.id,
    jobId: row.jobId,
    certId: row.certId,
    seq: row.seq,
    rowData: parseRowData(row.rowData),
    status: toStatus(row.status),
    attempts: row.attempts,
    r2Key: row.r2Key,
    error: row.error,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
  };
}
