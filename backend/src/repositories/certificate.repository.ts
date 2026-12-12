import type { CertificateStatus } from "@certora/shared";
import type { PrismaClient } from "../generated/prisma/client";
import type {
  CertificateRecord,
  CertificateRepository,
} from "../interfaces/certificate.interface";
import { toCertificateRecord } from "../mappers/certificate.mapper";

/**
 * D1-backed implementation using Prisma. D1 has no interactive transactions
 * through Prisma, so every method is a single idempotent statement.
 */
export class PrismaCertificateRepository implements CertificateRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByCertId(certId: string): Promise<CertificateRecord | null> {
    const row = await this.prisma.certificate.findUnique({ where: { certId } });
    return row ? toCertificateRecord(row) : null;
  }

  async listByJobId(jobId: string, limit: number, offset: number): Promise<CertificateRecord[]> {
    const rows = await this.prisma.certificate.findMany({
      where: { jobId },
      orderBy: { seq: "asc" },
      take: limit,
      skip: offset,
    });
    return rows.map(toCertificateRecord);
  }

  async countByJobIdAndStatus(jobId: string, status: CertificateStatus): Promise<number> {
    return this.prisma.certificate.count({ where: { jobId, status } });
  }

  /**
   * Claim a row with a conditional update, so duplicate queue deliveries race
   * safely: only the first delivery flips pending → processing.
   */
  async markProcessing(id: string): Promise<boolean> {
    const result = await this.prisma.certificate.updateMany({
      where: { id, status: "pending" },
      data: { status: "processing" },
    });
    return result.count > 0;
  }

  async markDone(id: string, r2Key: string): Promise<void> {
    await this.prisma.certificate.updateMany({
      where: { id },
      data: { status: "done", r2Key, error: null },
    });
  }

  async markFailed(id: string, error: string): Promise<number> {
    const updated = await this.prisma.certificate.updateMany({
      where: { id },
      data: { status: "pending", error, attempts: { increment: 1 } },
    });
    if (updated.count === 0) return 0;

    const row = await this.prisma.certificate.findUnique({
      where: { id },
      select: { attempts: true },
    });
    return row?.attempts ?? 0;
  }
}
