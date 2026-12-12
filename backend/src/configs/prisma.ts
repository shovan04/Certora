import { PrismaD1 } from "@prisma/adapter-d1";
import { PrismaClient } from "../generated/prisma/client";
import type { Env } from "../interfaces/env.interface";

/**
 * Prisma over the D1 binding. Workers isolates are short-lived, so create one
 * client per request (or per queue batch) and reuse it for that unit of work.
 */
export function createPrismaClient(env: Env): PrismaClient {
  const adapter = new PrismaD1(env.DB);
  return new PrismaClient({ adapter });
}
