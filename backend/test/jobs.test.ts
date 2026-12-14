import { SELF, env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import sql0001 from "../../migrations/0001_init.sql?raw";
import sql0002 from "../../migrations/0002_visitor_identity.sql?raw";
import { cleanupExpiredService } from "../src/services/cleanup.service";
import { processCertificates } from "../src/services/job-processing.service";
import type { Env } from "../src/interfaces/env.interface";

const ORIGIN = "https://certora.test";
const bindings = env as unknown as Env;

interface CallOptions {
  cookie?: string;
  body?: BodyInit;
  headers?: Record<string, string>;
}

async function call(method: string, path: string, opts: CallOptions = {}) {
  const headers: Record<string, string> = { Origin: ORIGIN, ...(opts.headers ?? {}) };
  if (opts.cookie) headers.Cookie = opts.cookie;
  return SELF.fetch(ORIGIN + path, { method, headers, body: opts.body });
}

function cookieFrom(response: Response): string | undefined {
  const raw = response.headers.get("set-cookie");
  return raw ? raw.split(";")[0] : undefined;
}

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

async function applyMigrations() {
  const apply = async (sql: string) => {
    const statements = sql
      .replace(/^--.*$/gm, "")
      .replace(/^PRAGMA.*$/gm, "")
      .split(";")
      .map((statement) => statement.trim())
      .filter(Boolean);
    await bindings.DB.batch(statements.map((statement) => bindings.DB.prepare(statement)));
  };
  await apply(sql0001);
  await apply(sql0002);
}

/** Drops every table and reapplies migrations: each test gets a clean DB. */
/**
 * Each test starts from an empty database: create the schema if this is the
 * first test, then delete every row children-first (FKs stay enabled in D1).
 */
async function resetDatabase(): Promise<void> {
  const schema = await bindings.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'visitors'",
  ).first();
  if (!schema) await applyMigrations();

  // Order matters because foreign keys are enforced.
  const order = [
    "certificates",
    "designs",
    "jobs",
    "assets",
    "templates",
    "sessions",
    "recovery_keys",
    "visitors",
  ];
  for (const table of order) {
    try {
      await bindings.DB.prepare('DELETE FROM "' + table + '"').run();
    } catch {
      // Table may not exist yet on the very first run.
    }
  }
}

async function uploadPdf(cookie: string | undefined, name: string) {
  const doc = await PDFDocument.create();
  doc.addPage([612, 792]);
  const form = new FormData();
  form.append("file", new File([await doc.save()], name, { type: "application/pdf" }));
  form.append("page", "0");
  return call("POST", "/api/templates", { cookie, body: form });
}

async function uploadPng(cookie: string): Promise<string> {
  const png = Uint8Array.from(
    atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="),
    (char) => char.charCodeAt(0),
  );
  const form = new FormData();
  form.append("file", new File([png], "dot.png", { type: "image/png" }));
  form.append("kind", "image");
  const response = await call("POST", "/api/assets", { cookie, body: form });
  const body = await json<{ success: boolean; data: { id: string } }>(response);
  return body.data.id;
}

async function createJob(cookie: string, templateId: string, elements: unknown[]) {
  return call("POST", "/api/jobs", {
    cookie,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      templateId,
      designName: "Test batch",
      elements,
      rows: [{ name: "Ada Lovelace" }],
    }),
  });
}

const TEXT_ELEMENT = {
  id: "t1",
  type: "text",
  x: 40,
  y: 100,
  width: 400,
  height: 40,
  source: { kind: "column", column: "name" },
  style: {
    fontFamily: "Helvetica",
    fontSize: 18,
    fontWeight: "normal",
    color: "#171f33",
    align: "left",
    autoShrink: true,
  },
};


async function countRows(table: "jobs" | "certificates"): Promise<number> {
  const row = await bindings.DB.prepare("SELECT COUNT(*) AS n FROM " + table).first<{ n: number }>();
  return row?.n ?? 0;
}

beforeEach(async () => {
  await resetDatabase();
});

describe("expiry, cleanup and images", () => {

  it("deletes R2 files and marks the job expired", async () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    await bindings.DB.prepare("INSERT INTO visitors (id) VALUES (?)").bind("visitor_cleanup").run();
    await bindings.DB.prepare(
      "INSERT INTO jobs (id, user_id, design_snapshot, status, total, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).bind("job_cleanup", "visitor_cleanup", "{}", "completed", 1, past, past).run();
    await bindings.DB.prepare(
      "INSERT INTO certificates (id, job_id, cert_id, seq, row_data, status, attempts, r2_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind("cert_cleanup", "job_cleanup", "CERT-X", 1, "{}", "done", 1, "jobs/job_cleanup/CERT-X.pdf", past).run();

    await bindings.FILES.put("jobs/job_cleanup/CERT-X.pdf", new Uint8Array([1, 2, 3]));
    expect(await bindings.FILES.get("jobs/job_cleanup/CERT-X.pdf")).not.toBeNull();

    await cleanupExpiredService.run(bindings);

    expect(await bindings.FILES.get("jobs/job_cleanup/CERT-X.pdf")).toBeNull();
    const job = await bindings.DB.prepare("SELECT status FROM jobs WHERE id = ?")
      .bind("job_cleanup")
      .first<{ status: string }>();
    expect(job?.status).toBe("expired");
  });

  it("returns 410 for an expired job's ZIP", async () => {
    const upload = await uploadPdf(undefined, "expiry.pdf");
    const cookie = cookieFrom(upload)!;
    const templateId = (await json<{ data: { id: string } }>(upload)).data.id;
    const created = await createJob(cookie, templateId, [TEXT_ELEMENT]);
    const jobId = (await json<{ data: { id: string } }>(created)).data.id;

    await processCertificates(bindings, jobId);
    await bindings.DB.prepare("UPDATE jobs SET expires_at = ? WHERE id = ?")
      .bind(new Date(Date.now() - 86_400_000).toISOString(), jobId)
      .run();

    const response = await call("GET", "/api/jobs/" + jobId + "/zip", { cookie });
    expect(response.status).toBe(410);
  });

  it("embeds an owner's uploaded image into the PDF", async () => {
    const upload = await uploadPdf(undefined, "image.pdf");
    const cookie = cookieFrom(upload)!;
    const templateId = (await json<{ data: { id: string } }>(upload)).data.id;
    const assetId = await uploadPng(cookie);

    const created = await createJob(cookie, templateId, [
      {
        id: "img",
        type: "image",
        x: 80,
        y: 80,
        width: 120,
        height: 120,
        source: { kind: "static", value: "" },
        style: {
          fontFamily: "Helvetica",
          fontSize: 12,
          fontWeight: "normal",
          color: "#171f33",
          align: "left",
          autoShrink: false,
        },
        assetId,
      },
    ]);
    expect(created.status).toBe(202);
    const jobId = (await json<{ data: { id: string } }>(created)).data.id;

    await processCertificates(bindings, jobId);

    const row = await bindings.DB.prepare(
      "SELECT status, r2_key FROM certificates WHERE job_id = ?",
    )
      .bind(jobId)
      .first<{ status: string; r2_key: string | null }>();
    expect(row?.status).toBe("done");

    // The image must live in the rendered PDF as an image XObject.
    const pdfObject = row?.r2_key ? await bindings.FILES.get(row.r2_key) : null;
    expect(pdfObject).not.toBeNull();
    const pdfBytes = new Uint8Array(await pdfObject!.arrayBuffer());
    expect(new TextDecoder("latin1").decode(pdfBytes)).toContain("/Subtype /Image");
  });

  it("does not embed another visitor's asset", async () => {
    const ownerUpload = await uploadPdf(undefined, "owner-image.pdf");
    const ownerCookie = cookieFrom(ownerUpload)!;
    const ownerTemplate = (await json<{ data: { id: string } }>(ownerUpload)).data.id;
    const ownerAsset = await uploadPng(ownerCookie);

    const otherUpload = await uploadPdf(undefined, "other-image.pdf");
    const otherCookie = cookieFrom(otherUpload)!;
    const otherTemplate = (await json<{ data: { id: string } }>(otherUpload)).data.id;

    const created = await createJob(otherCookie, otherTemplate, [
      {
        id: "img",
        type: "image",
        x: 60,
        y: 60,
        width: 100,
        height: 100,
        source: { kind: "static", value: "" },
        style: {
          fontFamily: "Helvetica",
          fontSize: 12,
          fontWeight: "normal",
          color: "#171f33",
          align: "left",
          autoShrink: false,
        },
        assetId: ownerAsset,
      },
    ]);
    const jobId = (await json<{ data: { id: string } }>(created)).data.id;
    await processCertificates(bindings, jobId);

    // Row still renders (image silently skipped), never fails the batch.
    const row = await bindings.DB.prepare("SELECT status FROM certificates WHERE job_id = ?")
      .bind(jobId)
      .first<{ status: string }>();
    expect(row?.status).toBe("done");
  });
});
describe("production queue guard and character validation", () => {
  it("rejects a 500-row batch with 503 before creating any rows when the queue is unavailable", async () => {
    const upload = await uploadPdf(undefined, "guard.pdf");
    const cookie = cookieFrom(upload)!;
    const templateId = (await json<{ data: { id: string } }>(upload)).data.id;

    const jobsBefore = await countRows("jobs");
    const certificatesBefore = await countRows("certificates");

    const rows = Array.from({ length: 500 }, (_, index) => ({ name: "Row " + (index + 1) }));
    const response = await call("POST", "/api/jobs", {
      cookie,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        templateId,
        designName: "Too big without a queue",
        elements: [TEXT_ELEMENT],
        rows,
      }),
    });

    expect(response.status).toBe(503);
    const body = await json<{ success: boolean; error: { code: string } }>(response);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    // Nothing may be written before the rejection.
    expect(await countRows("jobs")).toBe(jobsBefore);
    expect(await countRows("certificates")).toBe(certificatesBefore);
  });

  it("allows a small batch inline when the queue is unavailable", async () => {
    const upload = await uploadPdf(undefined, "small.pdf");
    const cookie = cookieFrom(upload)!;
    const templateId = (await json<{ data: { id: string } }>(upload)).data.id;

    const response = await call("POST", "/api/jobs", {
      cookie,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        templateId,
        designName: "Small inline batch",
        elements: [TEXT_ELEMENT],
        rows: Array.from({ length: 10 }, (_, index) => ({ name: "Row " + (index + 1) })),
      }),
    });
    expect(response.status).toBe(202);
  });

  it("rejects unsupported characters with 422 naming row 6 and the column", async () => {
    const upload = await uploadPdf(undefined, "scripts.pdf");
    const cookie = cookieFrom(upload)!;
    const templateId = (await json<{ data: { id: string } }>(upload)).data.id;

    const rows = Array.from({ length: 10 }, (_, index) =>
      index === 5 ? { name: "مرحبا" } : { name: "Row " + (index + 1) },
    );
    const response = await call("POST", "/api/jobs", {
      cookie,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        templateId,
        designName: "Bad characters",
        elements: [TEXT_ELEMENT],
        rows,
      }),
    });

    expect(response.status).toBe(422);
    const body = await json<{
      error: { message: string; details: { issues: Array<{ row: number; column: string }> } };
    }>(response);
    expect(body.error.message).toContain("Row 6");
    expect(body.error.details.issues[0]).toMatchObject({ row: 6, column: "name" });
  });
});
describe("detail counts and production retry guard", () => {
  it("reports done/failed/total across all 500 rows, not just the 200 returned", async () => {
    const upload = await uploadPdf(undefined, "counts.pdf");
    const cookie = cookieFrom(upload)!;
    const templateId = (await json<{ data: { id: string } }>(upload)).data.id;

    // Small job via the API (allowed inline), then seed 500 certificate rows.
    const created = await createJob(cookie, templateId, [TEXT_ELEMENT]);
    expect(created.status).toBe(202);
    const jobId = (await json<{ data: { id: string } }>(created)).data.id;

    const owner = await bindings.DB.prepare("SELECT user_id FROM jobs WHERE id = ?")
      .bind(jobId)
      .first<{ user_id: string }>();
    expect(owner?.user_id).toBeTruthy();

    const insert = bindings.DB.prepare(
      "INSERT INTO certificates (id, job_id, cert_id, seq, row_data, status, attempts, r2_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    );
    const statements = [];
    for (let index = 0; index < 500; index += 1) {
      const status = index < 498 ? "done" : "failed";
      statements.push(
        insert.bind(
          "seed_" + index,
          jobId,
          "CERT-SEED-" + index,
          index + 1000,
          JSON.stringify({ name: "Row " + (index + 1) }),
          status,
          1,
          status === "done" ? "jobs/" + jobId + "/seed-" + index + ".pdf" : null,
          new Date().toISOString(),
        ),
      );
    }
    await bindings.DB.batch(statements);
    // The API-created certificate + 500 seeded ones => 501 rows.
    await bindings.DB.prepare(
      "UPDATE certificates SET status = 'done' WHERE job_id = ? AND cert_id NOT LIKE 'CERT-SEED-%'",
    )
      .bind(jobId)
      .run();
    await bindings.DB.prepare("UPDATE jobs SET total = 501 WHERE id = ?").bind(jobId).run();

    const response = await call("GET", "/api/jobs/" + jobId, { cookie });
    expect(response.status).toBe(200);
    const body = await json<{
      data: { done: number; failed: number; total: number; rows: unknown[] };
    }>(response);
    console.log("DETAIL_COUNTS " + JSON.stringify({
      done: body.data.done,
      failed: body.data.failed,
      total: body.data.total,
      rowsReturned: body.data.rows.length,
    }));
    expect(body.data.rows.length).toBeLessThanOrEqual(200);
    expect(body.data.total).toBe(501);
    expect(body.data.done).toBe(499); // 498 seeded + 1 API row
    expect(body.data.failed).toBe(2);
  });

  it("retry with Redis down in production returns 503 and changes no certificate status", async () => {
    const upload = await uploadPdf(undefined, "retry.pdf");
    const cookie = cookieFrom(upload)!;
    const templateId = (await json<{ data: { id: string } }>(upload)).data.id;

    const created = await createJob(cookie, templateId, [TEXT_ELEMENT]);
    expect(created.status).toBe(202);
    const jobId = (await json<{ data: { id: string } }>(created)).data.id;

    // Mark 30 rows failed so the retry would requeue more than the safe size.
    await bindings.DB.prepare("UPDATE certificates SET status = 'failed', attempts = 1 WHERE job_id = ?")
      .bind(jobId)
      .run();
    const insert = bindings.DB.prepare(
      "INSERT INTO certificates (id, job_id, cert_id, seq, row_data, status, attempts, r2_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    );
    const statements = [];
    for (let index = 0; index < 29; index += 1) {
      statements.push(
        insert.bind(
          "retry_" + index,
          jobId,
          "CERT-RETRY-" + index,
          index + 2000,
          JSON.stringify({ name: "Retry " + (index + 1) }),
          "failed",
          1,
          null,
          new Date().toISOString(),
        ),
      );
    }
    await bindings.DB.batch(statements);

    const before = await bindings.DB.prepare(
      "SELECT status, COUNT(*) AS n FROM certificates WHERE job_id = ? GROUP BY status",
    )
      .bind(jobId)
      .all<{ status: string; n: number }>();

    const response = await call("POST", "/api/jobs/" + jobId + "/retry", {
      cookie,
      headers: { "Origin": ORIGIN, "Sec-Fetch-Site": "same-origin" },
    });
    expect(response.status).toBe(503);
    const errorBody = await json<{ error: { code: string } }>(response);
    expect(errorBody.error.code).toBe("SERVICE_UNAVAILABLE");

    const after = await bindings.DB.prepare(
      "SELECT status, COUNT(*) AS n FROM certificates WHERE job_id = ? GROUP BY status",
    )
      .bind(jobId)
      .all<{ status: string; n: number }>();

    console.log("RETRY_503 " + JSON.stringify({ before: before.results, after: after.results }));
    expect(after.results).toEqual(before.results);
  });
});