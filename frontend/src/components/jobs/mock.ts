/**
 * Mock batches for the Jobs page.
 *
 * TRD defines POST /api/jobs, GET /api/jobs/:id, POST /api/jobs/:id/retry and
 * GET /api/jobs/:id/zip, but there is no list route yet (proposed: GET /api/jobs).
 * Until it is approved the page renders this data through lib/jobs-api.ts.
 */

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

const NAMES = [
  "Aarav Sharma",
  "Priya Nair",
  "Liam O'Connor",
  "Sofia Alvarez",
  "Kenji Tanaka",
  "Amara Okafor",
  "Noah Weber",
  "Ishita Rao",
  "Elena Petrova",
  "Daniel Mbeki",
];

const ERRORS = [
  "Column 'name' is empty",
  "Row maps to a missing field",
  "Font missing a glyph",
  "Template page could not be rendered",
];

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

function certId(seq: number): string {
  return "CERT-2026-" + String(seq).padStart(4, "0");
}

function buildRows(total: number, done: number, failed: number, seedIndex: number): BatchRow[] {
  const rows: BatchRow[] = [];
  const sample = Math.min(10, total);
  const failedInSample = Math.min(failed, sample);

  for (let index = 0; index < sample; index += 1) {
    const seq = index + 1;
    const name = NAMES[(index + seedIndex) % NAMES.length] ?? NAMES[0]!;
    const status: RowStatus =
      failedInSample > 0 && index >= sample - failedInSample
        ? "failed"
        : index < done
          ? "generated"
          : "pending";
    rows.push({
      certId: certId(seq + seedIndex * 100),
      name,
      status,
      error:
        status === "failed"
          ? (ERRORS[(index + seedIndex) % ERRORS.length] ?? ERRORS[0]!)
          : null,
    });
  }

  return rows;
}

interface Seed {
  id: string;
  name: string;
  createdAt: string;
  status: BatchStatus;
  total: number;
  done: number;
  failed: number;
  expiresAt: string;
}

const SEEDS: Seed[] = [
  {
    id: "batch_winter_2026",
    name: "Winter Graduation 2026",
    createdAt: minutesAgo(125),
    status: "attention",
    total: 500,
    done: 497,
    failed: 3,
    expiresAt: daysFromNow(12),
  },
  {
    id: "batch_web_dev",
    name: "Web Development Workshop",
    createdAt: minutesAgo(21),
    status: "processing",
    total: 200,
    done: 142,
    failed: 0,
    expiresAt: daysFromNow(30),
  },
  {
    id: "batch_design_c4",
    name: "Design Bootcamp · Cohort 4",
    createdAt: minutesAgo(60 * 26),
    status: "completed",
    total: 300,
    done: 300,
    failed: 0,
    expiresAt: daysFromNow(28),
  },
  {
    id: "batch_faculty",
    name: "Faculty Excellence Awards",
    createdAt: minutesAgo(6),
    status: "pending",
    total: 100,
    done: 0,
    failed: 0,
    expiresAt: daysFromNow(30),
  },
  {
    id: "batch_internship_2025",
    name: "Summer Internship 2025",
    createdAt: minutesAgo(60 * 24 * 62),
    status: "expired",
    total: 150,
    done: 147,
    failed: 3,
    expiresAt: daysFromNow(-2),
  },
  {
    id: "batch_alumni",
    name: "Alumni Meet Certificates",
    createdAt: minutesAgo(60 * 24 * 3),
    status: "completed",
    total: 80,
    done: 80,
    failed: 0,
    expiresAt: daysFromNow(27),
  },
];

function buildBatches(): Batch[] {
  return SEEDS.map((seed, index) => ({
    ...seed,
    rows: buildRows(seed.total, seed.done, seed.failed, index),
  }));
}

let batches: Batch[] = buildBatches();
let tick = 0;

function clone(batch: Batch): Batch {
  return { ...batch, rows: batch.rows.map((row) => ({ ...row })) };
}

/**
 * Returns batches and advances the demo pipeline a little so polling shows
 * real progress. Pending batches start after two ticks; processing batches
 * gain rows until they complete.
 */
export function listMockBatches(): Batch[] {
  tick += 1;

  batches = batches.map((batch) => {
    if (batch.status === "pending" && tick >= 2) {
      return { ...batch, status: "processing", done: Math.min(batch.total, 8) };
    }
    if (batch.status === "processing") {
      const gained = 9 + (tick % 4) * 3;
      const done = Math.min(batch.total, batch.done + gained);
      return {
        ...batch,
        done,
        status: done >= batch.total ? "completed" : "processing",
        rows: rebuildProgress(batch, done),
      };
    }
    return batch;
  });

  return batches.map(clone);
}

function rebuildProgress(batch: Batch, done: number): BatchRow[] {
  const progress = Math.round((done / Math.max(1, batch.total)) * batch.rows.length);
  return batch.rows.map((row, index) => {
    if (row.status === "failed") return row;
    return { ...row, status: index < progress ? "generated" : "pending" };
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Simulates POST /api/jobs/:id/retry by requeueing failed rows. */
export async function retryMockBatch(id: string): Promise<number> {
  await delay(850);
  const batch = batches.find((entry) => entry.id === id);
  if (!batch) throw new Error("Batch not found");
  const requeued = batch.failed;

  batches = batches.map((entry) =>
    entry.id === id
      ? {
          ...entry,
          failed: 0,
          done: entry.total,
          status: "completed",
          rows: entry.rows.map((row) =>
            row.status === "failed" ? { ...row, status: "generated", error: null } : row,
          ),
        }
      : entry,
  );

  return requeued;
}

export function findMockBatch(id: string): Batch | null {
  const batch = batches.find((entry) => entry.id === id);
  return batch ? clone(batch) : null;
}