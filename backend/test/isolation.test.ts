import { SELF, env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import sql0001 from "../../migrations/0001_init.sql?raw";
import sql0002 from "../../migrations/0002_visitor_identity.sql?raw";

const ORIGIN = "https://certora.test";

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

function cookieFrom(res: Response): string | undefined {
  const raw = res.headers.get("set-cookie");
  return raw ? raw.split(";")[0] : undefined;
}

async function json<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

async function pdfFile(name: string): Promise<File> {
  const doc = await PDFDocument.create();
  doc.addPage([612, 792]);
  const bytes = await doc.save();
  return new File([bytes], name, { type: "application/pdf" });
}

async function upload(cookie: string | undefined, name: string) {
  const form = new FormData();
  form.append("file", await pdfFile(name));
  form.append("page", "0");
  return call("POST", "/api/templates", { cookie, body: form });
}

async function createBatch(cookie: string | undefined, templateId: string) {
  return call("POST", "/api/jobs", {
    cookie,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      templateId,
      designName: "Isolation batch",
      elements: [
        {
          id: "t1",
          type: "text",
          x: 50,
          y: 50,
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
        },
      ],
      rows: [{ name: "Ada" }],
    }),
  });
}

interface Envelope<T> {
  success: boolean;
  data: T;
}

describe("visitor isolation (plan step 7)", () => {
  let cookieA: string;
  let templateA: string;

  beforeAll(async () => {
    // cloudflare:test env is untyped without worker-configuration.d.ts.
    const db = (env as unknown as { DB: D1Database }).DB;
    // Apply migrations statement-by-statement: D1 exec rejects comment-only
    // chunks and PRAGMA, and our migrations contain no embedded semicolons.
    const apply = async (sql: string) => {
      const statements = sql
        .replace(/^--.*$/gm, "")
        .replace(/^PRAGMA.*$/gm, "")
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean);
      await db.batch(statements.map((s) => db.prepare(s)));
    };
    await apply(sql0001);
    await apply(sql0002);
  });

  it("a browser with no cookie sees nothing and gets no-store", async () => {
    const res = await call("GET", "/api/templates");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = await json<Envelope<unknown[]>>(res);
    expect(body.data).toEqual([]);
  });

  it("a made-up cookie sees nothing", async () => {
    const res = await call("GET", "/api/templates", {
      cookie: "__Host-visitor=" + "f".repeat(64),
    });
    const body = await json<Envelope<unknown[]>>(res);
    expect(body.data).toEqual([]);
  });

  it("first save creates the visitor and its cookie", async () => {
    const res = await upload(undefined, "a.pdf");
    expect(res.status).toBe(201);
    cookieA = cookieFrom(res)!;
    expect(cookieA).toMatch(/^__Host-visitor=[0-9a-f]{64}$/);
    const body = await json<Envelope<{ id: string }>>(res);
    templateA = body.data.id;

    const list = await json<Envelope<unknown[]>>(
      await call("GET", "/api/templates", { cookie: cookieA }),
    );
    expect(list.data).toHaveLength(1);
  });

  it("B never sees A's items, and cannot read, preview or delete them", async () => {
    const resB = await upload(undefined, "b.pdf");
    const cookieB = cookieFrom(resB)!;

    const listB = await json<Envelope<{ id: string }[]>>(
      await call("GET", "/api/templates", { cookie: cookieB }),
    );
    expect(listB.data.map((t) => t.id)).not.toContain(templateA);

    expect((await call("GET", "/api/templates/" + templateA, { cookie: cookieB })).status).toBe(404);
    expect((await call("GET", "/api/templates/" + templateA + "/preview", { cookie: cookieB })).status).toBe(404);
    expect((await call("DELETE", "/api/templates/" + templateA, { cookie: cookieB })).status).toBe(404);

    // A still owns exactly its own row.
    const listA = await json<Envelope<unknown[]>>(
      await call("GET", "/api/templates", { cookie: cookieA }),
    );
    expect(listA.data).toHaveLength(1);
  });

  it("a replaced recovery key no longer works; the new one restores", async () => {
    const first = await json<Envelope<{ link: string }>>(
      await call("POST", "/api/recovery-key", { cookie: cookieA }),
    );
    const oldKey = first.data.link.split("#")[1];

    const second = await json<Envelope<{ link: string }>>(
      await call("POST", "/api/recovery-key", { cookie: cookieA }),
    );
    const newKey = second.data.link.split("#")[1];
    expect(newKey).not.toBe(oldKey);

    const stale = await call("POST", "/api/restore", {
      body: JSON.stringify({ key: oldKey }),
      headers: { "Content-Type": "application/json" },
    });
    expect(stale.status).toBe(404);

    const restored = await call("POST", "/api/restore", {
      body: JSON.stringify({ key: newKey }),
      headers: { "Content-Type": "application/json" },
    });
    expect(restored.status).toBe(200);
    const cookieRestored = cookieFrom(restored)!;

    const list = await json<Envelope<{ id: string }[]>>(
      await call("GET", "/api/templates", { cookie: cookieRestored }),
    );
    expect(list.data.map((t) => t.id)).toContain(templateA);

    // Forget this device: the restored cookie stops working afterwards.
    expect((await call("POST", "/api/forget", { cookie: cookieRestored })).status).toBe(200);
    const after = await json<Envelope<unknown[]>>(
      await call("GET", "/api/templates", { cookie: cookieRestored }),
    );
    expect(after.data).toEqual([]);
  });

  it("blocks another visitor from every job route", async () => {
    const ownerUpload = await upload(undefined, "owner.pdf");
    const cookieOwner = cookieFrom(ownerUpload)!;
    const templateId = (await json<Envelope<{ id: string }>>(ownerUpload)).data.id;

    const created = await createBatch(cookieOwner, templateId);
    expect(created.status).toBe(202);
    const jobId = (await json<Envelope<{ id: string }>>(created)).data.id;

    const otherUpload = await upload(undefined, "other.pdf");
    const cookieOther = cookieFrom(otherUpload)!;

    for (const [method, suffix] of [
      ["GET", ""],
      ["GET", "/zip"],
      ["POST", "/retry"],
    ] as const) {
      const response = await call(method, "/api/jobs/" + jobId + suffix, {
        cookie: cookieOther,
      });
      expect(response.status).toBe(404);
    }

    const otherList = await json<Envelope<{ id: string }[]>>(
      await call("GET", "/api/jobs", { cookie: cookieOther }),
    );
    expect(otherList.data.map((job) => job.id)).not.toContain(jobId);

    // Another visitor cannot start a batch against this template either.
    const hijack = await createBatch(cookieOther, templateId);
    expect(hijack.status).toBe(404);

    // The owner still sees the job.
    const own = await call("GET", "/api/jobs/" + jobId, { cookie: cookieOwner });
    expect(own.status).toBe(200);
  });

    it("forget invalidates the original cookie too", async () => {
    expect((await call("POST", "/api/forget", { cookie: cookieA })).status).toBe(200);
    const after = await json<Envelope<unknown[]>>(
      await call("GET", "/api/templates", { cookie: cookieA }),
    );
    expect(after.data).toEqual([]);
  });
});