import { createPrismaClient } from "../configs/prisma";
import type { Env } from "../interfaces/env.interface";

const JOBS_PER_RUN = 20;
const DELETE_BATCH = 100;

/**
 * Daily cleanup: delete R2 objects for expired jobs, then mark them expired.
 * Verification rows stay in D1; only files go away (TRD §10).
 */
export class CleanupExpiredService {
  async run(env: Env): Promise<void> {
    const prisma = createPrismaClient(env);
    const expired = await prisma.job.findMany({
      where: { expiresAt: { lt: new Date() }, status: { not: "expired" } },
      take: JOBS_PER_RUN,
      select: { id: true },
    });
    if (expired.length === 0) return;

    for (const job of expired) {
      const prefix = "jobs/" + job.id + "/";
      let cursor: string | undefined;
      do {
        const listed = await env.FILES.list({ prefix, cursor, limit: DELETE_BATCH });
        if (listed.objects.length > 0) {
          await env.FILES.delete(listed.objects.map((object) => object.key));
        }
        cursor = listed.truncated ? listed.cursor : undefined;
      } while (cursor);

      await prisma.certificate.updateMany({ where: { jobId: job.id }, data: { r2Key: null } });
      await prisma.job.updateMany({ where: { id: job.id }, data: { status: "expired" } });
    }

    console.info({ message: "Cleanup tick", expiredJobs: expired.length });
  }
}

export const cleanupExpiredService = new CleanupExpiredService();
