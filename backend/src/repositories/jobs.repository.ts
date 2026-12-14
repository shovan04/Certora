import type { PrismaClient } from "../generated/prisma/client";
import type {
  JobDetail,
  JobListStatus,
  JobRow,
  JobRowStatus,
  JobSummary,
} from "../interfaces/job.interface";

const ROW_LIMIT = 200;

function parseJson(value: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function batchName(snapshot: string, id: string): string {
  const data = parseJson(snapshot);
  const name = data.designName ?? data.name;
  return typeof name === "string" && name.trim() ? name : "Batch " + id.slice(0, 6);
}

function deriveStatus(
  status: string,
  done: number,
  failed: number,
  expiresAt: Date,
): JobListStatus {
  if (expiresAt.getTime() < Date.now()) return "expired";
  if (status === "completed" && failed > 0) return "attention";
  if (status === "completed") return "completed";
  if (status === "processing") return "processing";
  if (status === "failed" && failed > 0) return "attention";
  return "pending";
}

function rowName(rowData: string): string {
  const data = parseJson(rowData);
  for (const key of ["name", "Name", "recipient", "Recipient"]) {
    const value = data[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  const first = Object.values(data).find((value) => typeof value === "string" && value.trim());
  return typeof first === "string" ? first : "—";
}

function rowStatus(status: string): JobRowStatus {
  if (status === "done") return "generated";
  if (status === "failed") return "failed";
  return "pending";
}

/**
 * Every query scopes to ownerId. Counts come from Certificate statuses, never
 * from a stored counter (TRD §4).
 */
export class JobsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(ownerId: string): Promise<JobSummary[]> {
    const jobs = await this.prisma.job.findMany({
      where: { userId: ownerId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        designSnapshot: true,
        status: true,
        total: true,
        createdAt: true,
        expiresAt: true,
      },
    });
    if (jobs.length === 0) return [];

    const grouped = await this.prisma.certificate.groupBy({
      by: ["jobId", "status"],
      where: { jobId: { in: jobs.map((job) => job.id) } },
      _count: { _all: true },
    });

    const counts = new Map<string, { done: number; failed: number }>();
    for (const row of grouped) {
      const entry = counts.get(row.jobId) ?? { done: 0, failed: 0 };
      if (row.status === "done") entry.done = row._count._all;
      if (row.status === "failed") entry.failed = row._count._all;
      counts.set(row.jobId, entry);
    }

    return jobs.map((job) => {
      const { done, failed } = counts.get(job.id) ?? { done: 0, failed: 0 };
      return {
        id: job.id,
        name: batchName(job.designSnapshot, job.id),
        createdAt: job.createdAt.toISOString(),
        status: deriveStatus(job.status, done, failed, job.expiresAt),
        total: job.total,
        done,
        failed,
        expiresAt: job.expiresAt.toISOString(),
      };
    });
  }

  async find(ownerId: string, id: string): Promise<JobDetail | null> {
    const job = await this.prisma.job.findFirst({
      where: { id, userId: ownerId },
      select: {
        id: true,
        designSnapshot: true,
        status: true,
        total: true,
        createdAt: true,
        expiresAt: true,
        certificates: {
          orderBy: { seq: "asc" },
          take: ROW_LIMIT,
          select: { certId: true, rowData: true, status: true, error: true },
        },
      },
    });
    if (!job) return null;

    // Counts must cover every certificate, not just the 200 rows returned.
    const grouped = await this.prisma.certificate.groupBy({
      by: ["status"],
      where: { jobId: job.id },
      _count: { _all: true },
    });
    let done = 0;
    let failed = 0;
    let counted = 0;
    for (const row of grouped) {
      counted += row._count._all;
      if (row.status === "done") done = row._count._all;
      if (row.status === "failed") failed = row._count._all;
    }
    const total = counted > 0 ? counted : job.total;

    const rows: JobRow[] = job.certificates.map((row) => ({
      certId: row.certId,
      name: rowName(row.rowData),
      status: rowStatus(row.status),
      error: row.error,
    }));

    return {
      id: job.id,
      name: batchName(job.designSnapshot, job.id),
      createdAt: job.createdAt.toISOString(),
      status: deriveStatus(job.status, done, failed, job.expiresAt),
      total,
      done,
      failed,
      expiresAt: job.expiresAt.toISOString(),
      rows,
    };
  }
}